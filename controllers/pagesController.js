const Trail = require('../models/trail');
const Event = require('../models/Event');
const SubscriptionPrice = require('../models/SubscriptionPrice');
const DailyTicketPrice = require('../models/DailyTicketPrice');
const RentalItem = require('../models/RentalItem');
const SchoolCourse = require('../models/SchoolCourse');
const SchoolSettings = require('../models/SchoolSettings');
const salleFormRoutes = require('../routes/salleFormRoutes');
const FAQ = require('../models/Faq');
const PopupAnnouncement = require('../models/PopupAnnouncement');
const Promotion = require('../models/Promotion');
const crypto = require('crypto');
const Schedule = require('../models/Schedule');

/* PAGE ACCUEIL */

exports.home = async (req, res) => {

    try {

        const [
            totalEvents,
            events,
            popupAnnouncement
        ] = await Promise.all([

            Event.countDocuments({}),

            Event.find({})
                .sort({ createdAt: -1 })
                .limit(3),

            PopupAnnouncement.findOne({
                isActive: true
            }).sort({
                updatedAt: -1
            })

        ]);


        res.render('index', {

            title: 'Accueil',

            events,

            totalEvents,

            popupAnnouncement

        });


    } catch (error) {

        console.error(
            'Erreur accueil :',
            error
        );


        res.render('index', {

            title: 'Accueil',

            events: [],

            totalEvents: 0,

            popupAnnouncement: null

        });

    }

};

/* BILLETS */
exports.tarifs = (req, res) => {
    res.render('tarifs/tarifs', {
        title: "Tarifs"
    });
};

exports.abonnements = async (req, res) => {
    try {
        const prices = await SubscriptionPrice.find({ isActive: true })
            .sort({ category: 1, order: 1 });

        const categoriesOrder = [
            'Tout temps',
            'Presque tout-temps',
            'Soirée',
            '3 jours',
            'Famille (3 personnes min.)',
            'Casiers',
            'Randonnée alpine'
        ];

        const groupedPrices = categoriesOrder.map(category => ({
            category,
            items: prices.filter(price => price.category === category)
        }));

        res.render('tarifs/abonnements', {
            title: 'Abonnements',
            groupedPrices
        });

    } catch (error) {
        console.error('Erreur abonnements :', error);

        res.render('tarifs/abonnements', {
            title: 'Abonnements',
            groupedPrices: []
        });
    }
};

exports.billets = async (req, res) => {
    try {
        const prices = await DailyTicketPrice.find({ isActive: true })
            .sort({
                categoryOrder: 1,
                ticketOrder: 1,
                ageOrder: 1
            });

        const groupedTickets = [];

        prices.forEach(price => {
            let categoryGroup = groupedTickets.find(group => group.category === price.category);

            if (!categoryGroup) {
                categoryGroup = {
                    category: price.category,
                    tickets: []
                };

                groupedTickets.push(categoryGroup);
            }

            let ticketGroup = categoryGroup.tickets.find(ticket => ticket.ticketType === price.ticketType);

            if (!ticketGroup) {
                ticketGroup = {
                    ticketType: price.ticketType,
                    items: []
                };

                categoryGroup.tickets.push(ticketGroup);
            }

            ticketGroup.items.push(price);
        });

        res.render('tarifs/billets', {
            title: 'Billets',
            groupedTickets
        });

    } catch (error) {
        console.error('Erreur billets :', error);

        res.render('tarifs/billets', {
            title: 'Billets',
            groupedTickets: []
        });
    }
};

exports.luge = (req, res) => {
    res.render('tarifs/luge', {
        title: "Luge"
    });
};

exports.randonnee = (req, res) => {
    res.render('tarifs/randonnee', {
        title: "Randonnée"
    });
};

/* MONTAGNE */
exports.horaires = async (req, res) => {

    try {

        let schedule = await Schedule.findOne({
            key: 'main'
        });

        // Création des horaires par défaut
        // lors de la première utilisation.

        if (!schedule) {
            schedule = await Schedule.create({
                key: 'main'
            });
        }

        res.render('montagne/horaires', {
            title: 'Horaires',
            schedules: schedule.sections
        });

    } catch (error) {

        console.error(
            'Erreur chargement horaires :',
            error
        );

        res.status(500).send(
            'Erreur lors du chargement des horaires.'
        );

    }

};

exports.promo = async (req, res) => {

    try {

        const promotions = await Promotion.find({
            isActive: true
        }).sort({
            sortOrder: 1,
            createdAt: -1
        });

        res.render('tarifs/promo', {
            title: "Promotions",
            promotions
        });

    } catch (error) {

        console.error("Erreur chargement promotions :", error);

        res.status(500).send("Erreur lors du chargement des promotions.");

    }

};

exports.pente_ecole = (req, res) => {
    res.render('montagne/pente_ecole', {
        title: "Pente école"
    });
};

exports.evenements = async (req, res) => {
    try {

        const allEvents = await Event
            .find()
            .sort({ dates: 1 });

        res.render('montagne/evenements', {
            title: 'Événements',
            allEvents
        });

    } catch (error) {

        console.error(
            "Erreur lors du chargement des événements :",
            error
        );

        res.status(500).send(
            "Erreur lors du chargement des événements."
        );
    }
};

exports.historique = (req, res) => {
    res.render('montagne/historique', {
        title: "Historique"
    });
};

/* ÉCOLE */
exports.groupe = async (req, res) => {

    try {

        const courses = await SchoolCourse.find({
            type: 'groupe',
            isActive: true
        }).sort({
            order: 1
        });

        const settings = await SchoolSettings.findOne();

        const preventeActive =
            settings ? settings.preventeActive : false;

        res.render('ecole/groupe', {

            title: 'Cours de groupe',

            courses,

            preventeActive

        });

    } catch (error) {

        console.error(
            'Erreur cours de groupe:',
            error
        );

        res.status(500).send(
            'Erreur lors du chargement des cours.'
        );

    }

};

exports.prive = async (req, res) => {

    try {

        const courses = await SchoolCourse.find({
            type: 'prive',
            isActive: true
        }).sort({
            order: 1
        });

        const settings = await SchoolSettings.findOne();

        const preventeActive =
            settings ? settings.preventeActive : false;

        res.render('ecole/prive', {

            title: 'Cours privés',

            courses,

            preventeActive

        });

    } catch (error) {

        console.error(
            'Erreur cours privés:',
            error
        );

        res.status(500).send(
            'Erreur lors du chargement des cours.'
        );

    }

};

exports.moniteur = (req, res) => {
    res.render('ecole/moniteur', {
        title: "Moniteur"
    });
};

exports.parents = (req, res) => {
    res.render('ecole/parents', {
        title: "Parents"
    });
};

exports.inscription = (req, res) => {
    res.render('ecole/inscription', {
        title: "Inscription aux cours",
        returnUrl: req.query.returnUrl || '/'
    });
};

exports.service = (req, res) => {
    res.render('service/service', {
        title: "Services"
    });
};

exports.scolaire = (req, res) => {
    res.render('service/scolaire', {
        title: "Groupes Scolaires"
    });
};

exports.location = async (req, res) => {
    try {
        const rentalItems = await RentalItem.find({ isActive: true }).sort({ order: 1 });

        res.render('service/location', {
            title: "Location",
            rentalItems
        });

    } catch (error) {
        console.error('Erreur location :', error);

        res.render('service/location', {
            title: "Location",
            rentalItems: []
        });
    }
};

exports.restauration = (req, res) => {
    res.render('service/restauration', {
        title: "Restauration"
    });
};

exports.ski_adapte = (req, res) => {
    res.render('service/ski_adapte', {
        title: "Ski adapté"
    });
};

exports.patrouille = (req, res) => {
    res.render('service/patrouille', {
        title: "Patrouille"
    });
};

exports.giftcard = (req, res) => {
    res.render('service/giftcard', {
        title: "Cartes-cadeaux"
    });
};

exports.boutique = (req, res) => {
    res.render('service/boutique', {
        title: "Boutique"
    });
};

exports.corpo = (req, res) => {
    res.render('service/corpo', {
        title: "Corpo"
    });
};

exports.corpo_form = (req, res) => {

    res.render('service/corpo_form', {

        title: "Activité groupe corporatifs",

        success: req.query.success === '1',

        error: req.query.error === '1'

    });

};

exports.salle_form = (req, res) => {
    res.render('service/salle_form', {
        title: "Location de salle",
        success: req.query.success === '1',
        error: req.query.error === '1'
    });
};

exports.montagne = (req, res) => {
    res.render('montagne/montagne', {
        title: "Montagne"
    });
};

exports.ecole = (req, res) => {
    res.render('ecole/ecole', {
        title: "École"
    });
};

exports.info_carrieres = (req, res) => {
    res.render('communication/info_carrieres', {
        title: "Infos et carrières"
    });
};

exports.contact = (req, res) => {
    const ts = Date.now().toString();
    const sig = crypto
        .createHmac('sha256', process.env.SESSION_SECRET)
        .update(ts)
        .digest('hex');

    res.render('communication/contact', {
        title: "Contact",
        formToken: `${ts}.${sig}`
    });
};

exports.faq = async (req, res) => {

    try {

        const faqs = await FAQ.find({
            isActive: true
        })
        .sort({
            order: 1
        });


        console.log('FAQ TROUVÉES :', faqs.length);


        const groupedFaqs = {

            abonnements: [],
            montagne: [],
            horaire: []

        };


        faqs.forEach(faq => {

            if (groupedFaqs[faq.category]) {

                groupedFaqs[faq.category].push(faq);

            }

        });


        console.log('FAQ GROUPÉES :', {

            abonnements: groupedFaqs.abonnements.length,

            montagne: groupedFaqs.montagne.length,

            horaire: groupedFaqs.horaire.length

        });


        res.render('communication/faq', {

            title: 'FAQ',

            groupedFaqs,
            
            success: req.query.success

        });


    } catch (error) {

        console.error(
            'Erreur lors du chargement des FAQ :',
            error
        );


        res.render('communication/faq', {

            title: 'FAQ',

            groupedFaqs: {

                abonnements: [],
                montagne: [],
                horaire: []

            }

        });

    }

};

exports.carrieres = async (req, res) => {
    try {
        let jobs = [];

        try {
            const Job = require('../models/Job');
            jobs = await Job.find({ isActive: true }).sort({ createdAt: -1 });
        } catch (dbError) {
            console.log("Aucun modèle Job trouvé ou erreur MongoDB :", dbError.message);
        }

        res.render('communication/carrieres', {
            title: 'Carrières',
            jobs: jobs
        });

    } catch (error) {
        console.error(error);

        res.render('communication/carrieres', {
            title: 'Carrières',
            jobs: []
        });
    }
};

exports.rfid = (req, res) => {
    res.render('RFID/rfid', {
        title: "RFID"
    });
};

exports.conditions = async (req, res) => {
    try {
        const trails = await Trail.find().sort({ trailNumber: 1 });

        res.render('montagne/conditions', {
            title: "Conditions",
            trails
        });

    } catch (error) {
        console.log(error);

        res.render('montagne/conditions', {
            title: "Conditions",
            trails: []
        });
    }
};