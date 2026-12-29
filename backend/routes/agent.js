const express = require('express');
const mongoose = require('mongoose');
const ApiKey = require('../models/ApiKey');
const Restaurant = require('../models/Restaurant');
const Review = require('../models/Review');
const ToTry = require('../models/ToTry');
const User = require('../models/User');
const { agentLimiter, agentIpLimiter } = require('../middleware/rateLimiter');
const { hashKey } = require('../utils/apiKey');
const { notifyNewReview } = require('./reviews');
const openapi = require('../config/agentOpenapi');

const router = express.Router();
const RATINGS = ['serviceRating', 'priceRating', 'menuRating'];
const APP_URL = 'https://how-i-ate-frontend.vercel.app/restaurants';

const round = (value) => Math.round(value * 10) / 10;
const average = (values) => (values.length ? round(values.reduce((sum, value) => sum + value, 0) / values.length) : null);
const score = (review) => (review.serviceRating + review.priceRating + review.menuRating) / 3;

// Descrizione pubblica: serve all'assistente per creare il connettore
router.get('/openapi.json', (req, res) => res.json(openapi(`https://${req.get('host')}/api/agent`)));

router.use(agentIpLimiter, async (req, res, next) => {
  try {
    const key = req.get('X-API-Key');
    const entry = key ? await ApiKey.findOne({ hash: hashKey(key) }) : null;
    const user = entry ? await User.findById(entry.user) : null;
    if (!user) return res.status(401).json({ message: 'Chiave API mancante o non valida' });

    req.user = { userId: user._id };
    entry.lastUsedAt = new Date();
    await entry.save();
    next();
  } catch (error) {
    console.error('[agent] Errore di autenticazione:', error.message);
    res.status(500).json({ message: 'Errore di autenticazione' });
  }
}, agentLimiter);

router.get('/places', async (req, res) => {
  try {
    const q = (req.query.q || '').toString().trim();
    if (q.length < 2) return res.status(400).json({ message: 'Scrivi almeno 2 caratteri' });

    // Ogni parola deve comparire nel nome o nell'indirizzo, in qualsiasi ordine
    const words = q.split(/\s+/).slice(0, 6).map((word) => new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'));
    const places = await Restaurant.find({ $and: words.map((word) => ({ $or: [{ name: word }, { address: word }] })) })
      .select('name address cuisine')
      .limit(10);

    const mine = await Review.find({ user: req.user.userId, restaurant: { $in: places.map((place) => place._id) } });
    const reviewed = new Set(mine.map((review) => String(review.restaurant)));

    if (!places.length) {
      // Un luogo nuovo non si crea da qui: si aggiunge dall'app, con la sua recensione
      const admin = await User.exists({ _id: req.user.userId, role: { $in: ['admin', 'superadmin'] } });
      const action = admin ? 'Aggiungi' : 'Suggerisci';
      return res.json({
        places: [],
        message: `Nessun luogo trovato per "${q}". Controlla il nome; se non è ancora su How I Ate, invita l'utente ad aprire l'app e toccare "${action}". Se ha l'app installata sul telefono la apra dalla sua icona, altrimenti usi il link.`,
        appUrl: APP_URL
      });
    }

    res.json({
      places: places.map((place) => ({
        id: place._id,
        name: place.name,
        address: place.address || '',
        cuisine: place.cuisine || '',
        alreadyReviewed: reviewed.has(String(place._id))
      }))
    });
  } catch (error) {
    console.error('[agent] Errore di ricerca:', error.message);
    res.status(500).json({ message: 'Errore nella ricerca' });
  }
});

// Cosa pensa chi c'è già stato
router.get('/places/:id/reviews', async (req, res) => {
  try {
    const place = mongoose.isValidObjectId(req.params.id) ? await Restaurant.findById(req.params.id) : null;
    if (!place) return res.status(404).json({ message: 'Luogo non trovato: cercalo prima con /places' });

    const reviews = await Review.find({ restaurant: place._id })
      .sort({ createdAt: -1 })
      .populate('user', 'username displayName');

    res.json({
      name: place.name,
      address: place.address || '',
      cuisine: place.cuisine || '',
      reviewCount: reviews.length,
      averages: {
        overall: average(reviews.map(score)),
        service: average(reviews.map((review) => review.serviceRating)),
        price: average(reviews.map((review) => review.priceRating)),
        menu: average(reviews.map((review) => review.menuRating))
      },
      // Le più recenti bastano per un riassunto; le medie le contano tutte
      reviews: reviews.slice(0, 20).map((review) => ({
        author: review.user?.displayName || review.user?.username || 'Utente eliminato',
        mine: String(review.user?._id) === String(req.user.userId),
        date: review.createdAt.toISOString().slice(0, 10),
        overall: round(score(review)),
        service: review.serviceRating,
        price: review.priceRating,
        menu: review.menuRating,
        comment: review.comment
      }))
    });
  } catch (error) {
    console.error('[agent] Errore nei pareri:', error.message);
    res.status(500).json({ message: 'Errore nel recupero dei pareri' });
  }
});

// La lista "Da provare" di chi possiede la chiave, in sola lettura
router.get('/to-try', async (req, res) => {
  try {
    const items = await ToTry.find({ user: req.user.userId, done: false })
      .sort({ createdAt: -1 })
      .populate('restaurant', 'name address cuisine');

    res.json({
      count: items.length,
      places: items.map((item) => ({
        id: item.restaurant?._id ?? null,
        name: item.restaurant?.name ?? item.name,
        address: item.restaurant?.address ?? item.address ?? '',
        cuisine: item.restaurant?.cuisine ?? '',
        onHowIAte: !!item.restaurant
      }))
    });
  } catch (error) {
    console.error('[agent] Errore nella lista:', error.message);
    res.status(500).json({ message: 'Errore nel recupero della lista' });
  }
});

// Solo creazione: con questa chiave non si modifica né si elimina nulla
router.post('/reviews', async (req, res) => {
  try {
    const { placeId, comment } = req.body || {};

    const invalid = RATINGS.filter((field) => {
      const value = req.body?.[field];
      return typeof value !== 'number' || value < 1 || value > 10;
    });
    if (invalid.length) {
      return res.status(400).json({ message: `Voti mancanti o fuori da 1-10: ${invalid.join(', ')}` });
    }

    const place = typeof placeId === 'string' && mongoose.isValidObjectId(placeId)
      ? await Restaurant.findById(placeId)
      : null;
    if (!place) return res.status(404).json({ message: 'Luogo non trovato: cercalo prima con /places' });

    if (await Review.exists({ restaurant: place._id, user: req.user.userId })) {
      return res.status(409).json({ message: `Hai già recensito "${place.name}"` });
    }

    const { serviceRating, priceRating, menuRating } = req.body;
    const review = await Review.create({
      restaurant: place._id, user: req.user.userId, serviceRating, priceRating, menuRating, comment
    });
    await review.populate('user', 'username email displayName');
    await notifyNewReview(place, review, req.user.userId);

    res.status(201).json({ message: `Recensione pubblicata per "${place.name}"`, reviewId: review._id });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'Hai già recensito questo luogo' });
    if (error.name === 'ValidationError') {
      return res.status(400).json({ message: Object.values(error.errors)[0]?.message });
    }
    console.error('[agent] Errore nella recensione:', error.message);
    res.status(500).json({ message: 'Errore nella pubblicazione' });
  }
});

module.exports = router;
