const mongoose = require('mongoose');

// Voce della lista "Da provare" di un utente. Può puntare a un luogo esistente
// oppure essere solo un nome: in quel caso il luogo non viene creato.
const toTrySchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  restaurant: { type: mongoose.Schema.Types.ObjectId, ref: 'Restaurant' },
  // Nome e indirizzo restano anche se il luogo collegato viene eliminato
  name: {
    type: String,
    required: [true, 'Il nome del luogo è obbligatorio'],
    trim: true,
    minlength: [2, 'Il nome deve avere almeno 2 caratteri'],
    maxlength: [200, 'Il nome è troppo lungo']
  },
  address: { type: String, trim: true, maxlength: 300 },
  googleMapsUrl: { type: String, trim: true, maxlength: 2048 },
  // Proposta inviata agli admin e non ancora valutata
  suggestion: { type: mongoose.Schema.Types.ObjectId, ref: 'Suggestion' },
  done: { type: Boolean, default: false },
  doneAt: { type: Date }
}, {
  timestamps: true
});

// Lo stesso luogo compare una volta sola nella lista di un utente
toTrySchema.index(
  { user: 1, restaurant: 1 },
  { unique: true, partialFilterExpression: { restaurant: { $exists: true } } }
);

module.exports = mongoose.model('ToTry', toTrySchema);
