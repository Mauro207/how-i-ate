const express = require('express');
const mongoose = require('mongoose');
const ToTry = require('../models/ToTry');
const Restaurant = require('../models/Restaurant');
const Review = require('../models/Review');
const Suggestion = require('../models/Suggestion');
const { authenticate } = require('../middleware/auth');
const { toTryLimiter } = require('../middleware/rateLimiter');
const { findPlace, samePlace } = require('../utils/placeMatch');

const router = express.Router();
router.use(authenticate);

const PLACE_FIELDS = 'name address cuisine googleMapsUrl';
const isId = (value) => typeof value === 'string' && mongoose.isValidObjectId(value);
const text = (value) => (typeof value === 'string' ? value.trim() : '');

const reviewedPlaces = async (userId, placeIds) => {
  const reviews = await Review.find({ user: userId, restaurant: { $in: placeIds } }).select('restaurant');
  return new Set(reviews.map((review) => String(review.restaurant)));
};

const serialize = async (userId, items) => {
  await ToTry.populate(items, { path: 'restaurant', select: PLACE_FIELDS });
  const reviewed = await reviewedPlaces(userId, items.map((item) => item.restaurant?._id).filter(Boolean));

  return items.map((item) => {
    const place = item.restaurant;
    return {
      _id: item._id,
      restaurantId: place?._id ?? null,
      name: place?.name ?? item.name,
      address: place?.address ?? item.address ?? '',
      cuisine: place?.cuisine ?? '',
      googleMapsUrl: place?.googleMapsUrl ?? item.googleMapsUrl ?? '',
      done: item.done,
      doneAt: item.doneAt ?? null,
      reviewed: !!place && reviewed.has(String(place._id)),
      suggestionPending: !place && !!item.suggestion,
      createdAt: item.createdAt
    };
  });
};

const serializeOne = async (userId, item) => (await serialize(userId, [item]))[0];

// Le voci scritte a mano si agganciano al luogo appena qualcuno lo crea
const linkExisting = async (items) => {
  const unlinked = items.filter((item) => !item.restaurant);
  if (!unlinked.length) return;

  const places = await Restaurant.find().select(PLACE_FIELDS).lean();
  const taken = new Set(items.map((item) => String(item.restaurant)).filter((id) => id !== 'undefined'));

  for (const item of unlinked) {
    const place = findPlace(item, places);
    if (!place || taken.has(String(place._id))) continue;
    item.restaurant = place._id;
    item.suggestion = undefined;
    taken.add(String(place._id));
    await item.save();
  }
};

const fail = (res, error, message) => {
  if (error.name === 'ValidationError') {
    return res.status(400).json({ message: Object.values(error.errors)[0]?.message || message });
  }
  console.error(`[to-try] ${message}:`, error.message);
  return res.status(500).json({ message });
};

router.get('/', async (req, res) => {
  try {
    const items = await ToTry.find({ user: req.user.userId }).sort({ createdAt: -1 });
    await linkExisting(items);
    res.json({ items: await serialize(req.user.userId, items) });
  } catch (error) {
    fail(res, error, 'Errore nel caricamento della lista');
  }
});

// Cosa vuole provare un altro utente: sola lettura, senza le voci già spuntate
router.get('/user/:id', async (req, res) => {
  try {
    if (!isId(req.params.id)) return res.status(400).json({ message: 'ID utente non valido' });

    const items = await ToTry.find({ user: req.params.id, done: false })
      .sort({ createdAt: -1 })
      .populate('restaurant', PLACE_FIELDS);

    res.json({
      items: items.map((item) => ({
        _id: item._id,
        restaurantId: item.restaurant?._id ?? null,
        name: item.restaurant?.name ?? item.name,
        address: item.restaurant?.address ?? item.address ?? '',
        cuisine: item.restaurant?.cuisine ?? ''
      }))
    });
  } catch (error) {
    fail(res, error, 'Errore nel caricamento della lista');
  }
});

// Aggiunge un luogo esistente (restaurantId) o un nome: non crea mai luoghi
router.post('/', toTryLimiter, async (req, res) => {
  try {
    const { userId } = req.user;
    const { restaurantId } = req.body;
    let data = {
      name: text(req.body.name),
      address: text(req.body.address),
      googleMapsUrl: text(req.body.googleMapsUrl)
    };
    let place = null;

    if (restaurantId) {
      place = isId(restaurantId) ? await Restaurant.findById(restaurantId).select(PLACE_FIELDS) : null;
      if (!place) return res.status(404).json({ message: 'Luogo non trovato' });
    } else {
      if (data.name.length < 2) {
        return res.status(400).json({ message: 'Il nome deve avere almeno 2 caratteri' });
      }
      place = findPlace(data, await Restaurant.find().select(PLACE_FIELDS).lean());
    }

    if (place) {
      data = { name: place.name, address: place.address, googleMapsUrl: place.googleMapsUrl, restaurant: place._id };
    }

    const mine = await ToTry.find({ user: userId });
    const existing = place
      ? mine.find((item) => String(item.restaurant) === String(place._id))
      : mine.find((item) => !item.restaurant && samePlace(item, data));

    if (existing) {
      return res.json({ item: await serializeOne(userId, existing), existed: true });
    }

    const item = await ToTry.create({ ...data, user: userId });
    res.status(201).json({ item: await serializeOne(userId, item), existed: false });
  } catch (error) {
    fail(res, error, 'Errore durante l\'aggiunta alla lista');
  }
});

// Spunta, oppure collega la voce al luogo creato o proposto
router.patch('/:id', toTryLimiter, async (req, res) => {
  try {
    const { userId } = req.user;
    const item = isId(req.params.id) ? await ToTry.findOne({ _id: req.params.id, user: userId }) : null;
    if (!item) return res.status(404).json({ message: 'Voce non trovata' });

    const { done, restaurantId, suggestionId } = req.body;

    if (typeof done === 'boolean') {
      item.done = done;
      item.doneAt = done ? new Date() : undefined;
    }

    if (suggestionId) {
      const own = isId(suggestionId) && (await Suggestion.exists({ _id: suggestionId, suggestedBy: userId }));
      if (!own) return res.status(404).json({ message: 'Suggerimento non trovato' });
      item.suggestion = suggestionId;
    }

    if (restaurantId) {
      const place = isId(restaurantId) ? await Restaurant.findById(restaurantId).select(PLACE_FIELDS) : null;
      if (!place) return res.status(404).json({ message: 'Luogo non trovato' });

      // Il luogo era già in lista: resta quella voce, questa sparisce
      const other = await ToTry.findOne({ user: userId, restaurant: place._id, _id: { $ne: item._id } });
      if (other) {
        if (item.done && !other.done) {
          other.done = true;
          other.doneAt = item.doneAt;
          await other.save();
        }
        await item.deleteOne();
        return res.json({ item: await serializeOne(userId, other), removedId: item._id });
      }

      item.restaurant = place._id;
      item.name = place.name;
      item.address = place.address;
      item.suggestion = undefined;
    }

    await item.save();
    res.json({ item: await serializeOne(userId, item) });
  } catch (error) {
    fail(res, error, 'Errore durante l\'aggiornamento della lista');
  }
});

router.delete('/:id', toTryLimiter, async (req, res) => {
  try {
    const deleted = isId(req.params.id)
      ? await ToTry.findOneAndDelete({ _id: req.params.id, user: req.user.userId })
      : null;
    if (!deleted) return res.status(404).json({ message: 'Voce non trovata' });
    res.json({ message: 'Rimosso dalla lista' });
  } catch (error) {
    fail(res, error, 'Errore durante la rimozione');
  }
});

module.exports = router;
