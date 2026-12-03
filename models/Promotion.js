
const mongoose = require('mongoose');

const promotionSchema = new mongoose.Schema({

    // TITRE DE LA PROMOTION
    title: {
        type: String,
        required: true,
        trim: true,
        maxlength: 150
    },

    // CATÉGORIE (Resto-bar, Cafétéria, etc.)
    category: {
        type: String,
        required: true,
        trim: true,
        maxlength: 100
    },

    // DESCRIPTION
    description: {
        type: String,
        default: '',
        trim: true,
        maxlength: 2000
    },

    // IMAGE
    image: {
        type: String,
        default: ''
    },

    // DATE DE DÉBUT
    startDate: {
        type: Date,
        default: null
    },

    // DATE DE FIN
    endDate: {
        type: Date,
        default: null
    },

    // HORAIRE OU INFORMATION COMPLÉMENTAIRE
    schedule: {
        type: String,
        default: '',
        trim: true,
        maxlength: 200
    },

    // PRIX OU OFFRE
    price: {
        type: String,
        default: '',
        trim: true,
        maxlength: 100
    },

    // LIEN DU BOUTON
    link: {
        type: String,
        default: '/contact',
        trim: true,
        maxlength: 1000
    },

    // TEXTE DU BOUTON
    buttonText: {
        type: String,
        default: 'Nous contacter',
        trim: true,
        maxlength: 100
    },

    // ACTIVATION / DÉSACTIVATION
    isActive: {
        type: Boolean,
        default: true
    },

    // ORDRE D'AFFICHAGE
    sortOrder: {
        type: Number,
        default: 0
    }

}, {
    timestamps: true
});


// EXPORTATION
module.exports = mongoose.model(
    'Promotion',
    promotionSchema
);
