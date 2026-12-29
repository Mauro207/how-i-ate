const mongoose = require('mongoose');

// Chiave per un assistente AI: vale solo per le rotte /api/agent.
// Si conserva l'impronta, mai la chiave in chiaro.
const apiKeySchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  hash: { type: String, required: true, unique: true },
  lastUsedAt: { type: Date }
}, { timestamps: true });

module.exports = mongoose.model('ApiKey', apiKeySchema);
