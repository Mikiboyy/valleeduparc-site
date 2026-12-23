
const mongoose = require('mongoose');

const scheduleSchema = new mongoose.Schema(
    {
        key: {
            type: String,
            default: 'main',
            unique: true
        },

        sections: {
            type: [
                {
                    title: {
                        type: String,
                        required: true
                    },

                    period: {
                        type: String,
                        default: ''
                    },

                    entries: [
                        {
                            label: {
                                type: String,
                                required: true
                            },

                            hours: {
                                type: String,
                                required: true
                            }
                        }
                    ]
                }
            ],

            default: () => [
                {
                    title: 'Horaire saison de glisse 2026-2027',
                    period: '',
                    entries: [
                        { label: 'Dimanche', hours: '9h à 16h' },
                        { label: 'Lundi', hours: '9h à 16h' },
                        { label: 'Mardi', hours: '9h à 16h' },
                        { label: 'Mercredi', hours: '9h à 21h30' },
                        { label: 'Jeudi', hours: '9h à 21h30' },
                        { label: 'Vendredi', hours: '9h à 21h30' },
                        { label: 'Samedi', hours: '9h à 21h30' }
                    ]
                },
                {
                    title: 'Horaire pour la période des fêtes',
                    period: 'Du 23 décembre 2026 au 3 janvier 2027',
                    entries: [
                        { label: 'Dimanche 20 décembre', hours: '9h à 16h' },
                        { label: 'Lundi 21 décembre', hours: '9h à 16h' },
                        { label: 'Mardi 22 décembre', hours: '9h à 21h30' },
                        { label: 'Mercredi 23 décembre', hours: '9h à 21h30' },
                        { label: 'Jeudi 24 décembre', hours: '9h à 15h' },
                        { label: 'Vendredi 25 décembre', hours: 'Fermé' },
                        { label: 'Samedi 26 décembre', hours: '9h à 21h30' },
                        { label: 'Dimanche 27 décembre', hours: '9h à 21h30' },
                        { label: 'Lundi 28 décembre', hours: '9h à 21h30' },
                        { label: 'Mardi 29 décembre', hours: '9h à 21h30' },
                        { label: 'Mercredi 30 décembre', hours: '9h à 21h30' },
                        { label: 'Jeudi 31 décembre', hours: '9h à 15h' },
                        { label: 'Vendredi 1er janvier', hours: 'Fermé' },
                        { label: 'Samedi 2 janvier', hours: '9h à 21h30' },
                        { label: 'Dimanche 3 janvier', hours: '9h à 16h' }
                    ]
                },
                {
                    title: 'Horaire pour la semaine de relâche 2027',
                    period: 'Du 28 février au 6 mars 2027',
                    entries: [
                        { label: 'Dimanche 28 février', hours: '9h à 21h30' },
                        { label: 'Lundi 1er mars', hours: '9h à 21h30' },
                        { label: 'Mardi 2 mars', hours: '9h à 21h30' },
                        { label: 'Mercredi 3 mars', hours: '9h à 21h30' },
                        { label: 'Jeudi 4 mars', hours: '9h à 21h30' },
                        { label: 'Vendredi 5 mars', hours: '9h à 21h30' },
                        { label: 'Samedi 6 mars', hours: '9h à 21h30' }
                    ]
                }
            ]
        }
    },
    {
        timestamps: true
    }
);

module.exports =
    mongoose.models.Schedule ||
    mongoose.model('Schedule', scheduleSchema);
