
const express = require('express');
const Suggestion = require('../models/Suggestion');
const Restaurant = require('../models/Restaurant');
const User = require('../models/User');
const Review = require('../models/Review');
const ToTry = require('../models/ToTry');
const { authenticate, authorize } = require('../middleware/auth');
const { writeLimiter } = require('../middleware/rateLimiter');
const { sendPushToAll, sendPushToUsers } = require('../services/pushNotifications');

const router = express.Router();

// Submit a suggestion (all authenticated users)
router.post('/', authenticate, writeLimiter, async (req, res) => {
  try {
    const { name, description, address, cuisine, googleMapsUrl, instagramUrl, review } = req.body;

    if (!name) {
      return res.status(400).json({ message: 'Restaurant name is required' });
    }
    // Controllo presenza e validità della recensione
    if (!review || typeof review !== 'object') {
      return res.status(400).json({ message: 'Review is required' });
    }
    const { serviceRating, priceRating, menuRating, comment } = review;
    if (
      serviceRating == null || priceRating == null || menuRating == null ||
      typeof comment !== 'string' || comment.trim().length < 5
    ) {
      return res.status(400).json({ message: 'All review fields are required and valid' });
    }

    // Crea il suggerimento
    const suggestion = new Suggestion({
      name,
      description,
      address,
      cuisine,
      googleMapsUrl,
      instagramUrl,
      suggestedBy: req.user.userId
    });
    await suggestion.save();
    await suggestion.populate('suggestedBy', 'username email displayName');

    // Crea la recensione associata al suggerimento (campo restaurant = suggestion._id, tipo ObjectId)
    const reviewDoc = new Review({
      restaurant: suggestion._id, // NOTA: qui usiamo il suggestion._id come riferimento temporaneo
      user: req.user.userId,
      serviceRating,
      priceRating,
      menuRating,
      comment
    });
    await reviewDoc.save();

    // INVIO NOTIFICA SOLO AGLI ADMIN/SUPERADMIN
    const admins = await User.find({ role: { $in: ['admin', 'superadmin'] } }, '_id');
    const adminIds = admins.map(u => u._id);
    if (adminIds.length) {
      // Il suggerimento è già salvato: un errore di invio non deve farlo fallire
      await sendPushToUsers(adminIds.filter(id => String(id) !== String(req.user.userId)), {
        title: 'Nuovo suggerimento ricevuto!',
        body: `È stato inviato un nuovo suggerimento: ${name}`,
        url: '/suggestions'
      }).catch(err => console.error('[push] Errore invio notifica suggerimento:', err.message));
    }

    res.status(201).json({
      message: 'Suggestion and review submitted successfully',
      suggestion,
      review: reviewDoc
    });
  } catch (error) {
    if (error.name === 'ValidationError') {
      const firstError = Object.values(error.errors || {})[0];
      return res.status(400).json({
        message: firstError?.message || 'Invalid suggestion data'
      });
    }
    res.status(500).json({
      message: 'Error submitting suggestion and review',
      error: error.message
    });
  }
});

// Get all pending suggestions (admin/superadmin only)
router.get('/', authenticate, authorize('admin', 'superadmin'), async (req, res) => {
  try {
    const suggestions = await Suggestion.find({ status: 'pending' })
      .populate('suggestedBy', 'username email displayName')
      .sort({ createdAt: -1 });

    res.json({
      count: suggestions.length,
      suggestions
    });
  } catch (error) {
    res.status(500).json({
      message: 'Error fetching suggestions',
      error: error.message
    });
  }
});

// Approve a suggestion (admin/superadmin only) - creates a restaurant from it
router.put('/:id/approve', authenticate, writeLimiter, authorize('admin', 'superadmin'), async (req, res) => {
  try {
    const suggestion = await Suggestion.findById(req.params.id);

    if (!suggestion) {
      return res.status(404).json({ message: 'Suggerimento non trovato' });
    }

    const suggestionReviews = await Review.find({ restaurant: suggestion._id });

    if (!suggestionReviews.length) {
      return res.status(400).json({
        message: 'Non è possibile approvare il suggerimento senza la recensione richiesta. Assicurati di aver inviato una recensione valida insieme al suggerimento.'
      });
    }

    const restaurant = new Restaurant({
      name: suggestion.name,
      description: suggestion.description,
      address: suggestion.address,
      cuisine: suggestion.cuisine,
      googleMapsUrl: suggestion.googleMapsUrl,
      instagramUrl: suggestion.instagramUrl,
      createdBy: req.user.userId,
      suggestedBy: suggestion.suggestedBy
    });

    await restaurant.save();
    await Review.updateMany(
      { restaurant: suggestion._id },
      { $set: { restaurant: restaurant._id } }
    );
    await restaurant.populate('createdBy', 'username email displayName');

    // Chi aveva il luogo in lista lo ritrova collegato; un errore qui non annulla l'approvazione
    await ToTry.updateMany(
      { suggestion: suggestion._id },
      { $set: { restaurant: restaurant._id }, $unset: { suggestion: 1 } }
    ).catch(err => console.error('[to-try] Errore collegamento dopo approvazione:', err.message));

    // Invia notifica push a tutti gli iscritti, come nella creazione admin di un nuovo luogo
    await Suggestion.findByIdAndDelete(req.params.id);

    // Chi ha proposto il luogo riceve un avviso dedicato, tutti gli altri quello generico
    const url = `/restaurants/${restaurant._id}`;
    const proposer = suggestion.suggestedBy;
    await Promise.all([
      String(proposer) === String(req.user.userId) ? null : sendPushToUsers([proposer], {
        title: 'Suggerimento approvato!',
        body: `"${restaurant.name}" ora è su How I Ate.`,
        url
      }),
      sendPushToAll({
        title: 'Nuovo luogo aggiunto!',
        body: `Ora puoi recensire "${restaurant.name}"!`,
        url
      }, { exclude: [proposer, req.user.userId] })
    ]).catch(err => console.error('[push] Errore invio notifica approvazione:', err.message));

    res.json({
      message: 'Suggestion approved and restaurant created',
      restaurant
    });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(404).json({ message: 'Suggestion not found' });
    }
    if (error.name === 'ValidationError') {
      const firstError = Object.values(error.errors || {})[0];
      return res.status(400).json({
        message: firstError?.message || 'Invalid suggestion data'
      });
    }
    res.status(500).json({
      message: 'Error approving suggestion',
      error: error.message
    });
  }
});

// Reject a suggestion (admin/superadmin only) - deletes it
router.delete('/:id', authenticate, writeLimiter, authorize('admin', 'superadmin'), async (req, res) => {
  try {
    // Cancella la recensione associata (restaurant = suggestion._id)
    await Review.deleteMany({ restaurant: req.params.id });
    const deleted = await Suggestion.findByIdAndDelete(req.params.id);

    if (!deleted) {
      return res.status(404).json({ message: 'Suggestion not found' });
    }

    await ToTry.updateMany({ suggestion: req.params.id }, { $unset: { suggestion: 1 } });

    res.json({ message: 'Suggestion and review rejected' });
  } catch (error) {
    if (error.kind === 'ObjectId') {
      return res.status(404).json({ message: 'Suggestion not found' });
    }
    res.status(500).json({
      message: 'Error rejecting suggestion and review',
      error: error.message
    });
  }
});

module.exports = router;
