// Specifica delle sole rotte usabili con la chiave di un assistente AI
const rating = (description) => ({ type: 'number', minimum: 1, maximum: 10, description });
const json = (schema) => ({ content: { 'application/json': { schema } } });

module.exports = (baseUrl) => ({
  openapi: '3.0.3',
  info: {
    title: 'How I Ate - assistente',
    version: '1.0.0',
    description: 'Cosa si può fare: leggere i posti da provare dell\'utente, riferire i pareri su un luogo e pubblicare una recensione. Se la ricerca non trova nulla, non creare il luogo: riferisci il messaggio e il link appUrl. Prima di pubblicare rileggi all\'utente luogo, voti e commento e attendi la sua conferma. Non inventare voti o commenti: se mancano, chiedili. Se i luoghi trovati sono più di uno, chiedi quale.'
  },
  servers: [{ url: baseUrl }],
  components: { securitySchemes: { apiKey: { type: 'apiKey', in: 'header', name: 'X-API-Key' } } },
  security: [{ apiKey: [] }],
  paths: {
    '/places': {
      get: {
        operationId: 'searchPlaces',
        summary: 'Cerca un luogo per nome o città. Non modifica nulla.',
        parameters: [{ name: 'q', in: 'query', required: true, schema: { type: 'string', minLength: 2 } }],
        responses: { 200: { description: 'Luoghi trovati, con id e alreadyReviewed. Se non ce ne sono: message e appUrl da mostrare all\'utente' } }
      }
    },
    '/places/{id}/reviews': {
      get: {
        operationId: 'getPlaceFeedback',
        summary: 'Pareri su un luogo: medie e commenti di chi c\'è stato. Riassumili senza inventare.',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' }, description: 'id restituito da searchPlaces' }],
        responses: {
          200: { description: 'reviewCount, medie da 1 a 10 e ultime recensioni. reviewCount 0: nessuno l\'ha ancora recensito' },
          404: { description: 'Luogo non trovato' }
        }
      }
    },
    '/to-try': {
      get: {
        operationId: 'listPlacesToTry',
        summary: 'Elenco dei posti che l\'utente vuole provare e non ha ancora spuntato. Non modifica nulla.',
        responses: { 200: { description: 'count e places' } }
      }
    },
    '/reviews': {
      post: {
        operationId: 'publishReview',
        summary: 'Pubblica una recensione a nome dell\'utente, solo dopo la sua conferma. Gli altri utenti ricevono una notifica.',
        requestBody: {
          required: true,
          ...json({
            type: 'object',
            required: ['placeId', 'serviceRating', 'priceRating', 'menuRating', 'comment'],
            properties: {
              placeId: { type: 'string', description: 'id restituito da searchPlaces' },
              serviceRating: rating('Voto al servizio'),
              priceRating: rating('Voto al prezzo'),
              menuRating: rating('Voto al menu'),
              comment: { type: 'string', minLength: 5, maxLength: 600 }
            }
          })
        },
        responses: {
          201: { description: 'Pubblicata' },
          404: { description: 'Luogo non trovato' },
          409: { description: 'Luogo già recensito' }
        }
      }
    }
  }
});
