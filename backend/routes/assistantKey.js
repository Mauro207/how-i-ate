const express = require('express');
const ApiKey = require('../models/ApiKey');
const { authenticate } = require('../middleware/auth');
const { writeLimiter } = require('../middleware/rateLimiter');
const { generateKey, hashKey } = require('../utils/apiKey');

// Ogni utente gestisce la chiave del proprio assistente, dalle Impostazioni
const router = express.Router();
router.use(authenticate);

const fail = (res, error) => {
  console.error('[assistant-key]', error.message);
  res.status(500).json({ message: 'Operazione non riuscita, riprova.' });
};

router.get('/', async (req, res) => {
  try {
    const entry = await ApiKey.findOne({ user: req.user.userId });
    res.json({ active: !!entry, lastUsedAt: entry?.lastUsedAt ?? null });
  } catch (error) {
    fail(res, error);
  }
});

// La chiave compare solo in questa risposta; una nuova sostituisce la precedente
router.post('/', writeLimiter, async (req, res) => {
  try {
    const key = generateKey();
    await ApiKey.findOneAndUpdate(
      { user: req.user.userId },
      { $set: { hash: hashKey(key) }, $unset: { lastUsedAt: 1 } },
      { upsert: true }
    );
    res.status(201).json({ key });
  } catch (error) {
    fail(res, error);
  }
});

router.delete('/', writeLimiter, async (req, res) => {
  try {
    await ApiKey.deleteMany({ user: req.user.userId });
    res.json({ message: 'Assistente scollegato' });
  } catch (error) {
    fail(res, error);
  }
});

module.exports = router;
