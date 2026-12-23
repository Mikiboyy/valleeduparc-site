const express = require('express');
const router = express.Router();

const { rateLimit } = require('express-rate-limit');

const streamifier = require('streamifier');

const cloudinary = require('../config/cloudinary');

const upload = require('../middleware/upload');

const Admin = require('../models/Admin');
const Event = require('../models/Event');
const Job = require('../models/Job');
const Promotion = require('../models/Promotion');
const Trail = require('../models/trail');
const FAQ = require('../models/Faq');
const PopupAnnouncement = require('../models/PopupAnnouncement');
const Schedule = require('../models/Schedule');

const SubscriptionPrice = require('../models/SubscriptionPrice');
const DailyTicketPrice = require('../models/DailyTicketPrice');
const SchoolCourse = require('../models/SchoolCourse');
const SchoolSettings = require('../models/SchoolSettings');
const RentalItem = require('../models/RentalItem');

const {
    requireLogin,
    requireRole,
    canAccess
} = require('../middleware/adminAuth');

const {
    body,
    validationResult
} = require('express-validator');

/* =========================
   PROTECTION LOGIN ADMIN
   ANTI BRUTE-FORCE
========================= */

const loginLimiter = rateLimit({

    windowMs: 15 * 60 * 1000,

    limit: 5,

    standardHeaders: 'draft-8',

    legacyHeaders: false,

    message: 'Trop de tentatives de connexion. Veuillez réessayer dans 15 minutes.'

});


/* =========================
   PROTECTION ADMIN
========================= */

const adminLimiter = rateLimit({

    windowMs: 15 * 60 * 1000,

    limit: 200,

    standardHeaders: 'draft-8',

    legacyHeaders: false,

    message:
        'Trop de requêtes. Veuillez réessayer plus tard.'

});


/* =========================================================
   UPLOAD CLOUDINARY
========================================================= */

async function uploadImageToCloudinary(
    buffer,
    folder
) {

    return new Promise((resolve, reject) => {

        const stream =
            cloudinary.uploader.upload_stream(

                {
                    folder: folder,
                    resource_type: 'image'
                },

                (error, result) => {

                    if (error) {

                        return reject(error);

                    }

                    resolve(result);

                }

            );


        streamifier
            .createReadStream(buffer)
            .pipe(stream);

    });

}

/* =========================================================
   CONNEXION
========================================================= */

router.get('/login', (req, res) => {

    res.render('admin/login', {

        title: 'Connexion admin',

        layout: 'layout',

        error: req.query.error

    });

});


router.post('/login', loginLimiter, 

    [
        body('username')
            .trim()
            .notEmpty()
            .withMessage('Nom utilisateur obligatoire.')
            .isLength({
                max: 100
            }),

        body('password')
            .notEmpty()
            .withMessage('Mot de passe obligatoire.')
            .isLength({
                max: 200
            })
    ],
    
    async (req, res) => {

        const errors =
            validationResult(req);

        if (!errors.isEmpty()) {

            return res.redirect(
                '/admin-vdp/login?error=1'
            );

        }

    try {

        const { username, password } = req.body;

        /* Vérification des champs */

        if (!username || !password) {

            return res.redirect(
                '/admin-vdp/login?error=1'
            );

        }

        /* Recherche de l'utilisateur */

        const admin = await Admin.findOne({
            username: username.trim()
        });

        if (!admin) {

            console.log(
                'Utilisateur inexistant :',
                username
            );

            return res.redirect(
                '/admin-vdp/login?error=1'
            );

        }

        /* Vérification du compte */

        if (admin.isActive === false) {

            return res.redirect(
                '/admin-vdp/login?error=1'
            );

        }

        /* Vérification du mot de passe */

        const validPassword =
            await admin.comparePassword(password);

        if (!validPassword) {

            return res.redirect(
                '/admin-vdp/login?error=1'
            );

        }

        /* Création de la session */

        req.session.admin = {

            id: admin._id.toString(),

            username: admin.username,

            role: admin.role,

            ip: req.ip

        };

        res.redirect('/admin-vdp');

    } catch (error) {

        console.error(
            'ERREUR LOGIN ADMIN :',
            error
        );

        res.redirect(
            '/admin-vdp/login?error=1'
        );

    }

});


/* =========================================================
   DÉCONNEXION
========================================================= */

/*
   IMPORTANT :
   Il ne doit avoir qu'une seule route /logout.
*/

router.get('/logout', (req, res) => {

    req.session.destroy((error) => {

        if (error) {

            console.error(
                'Erreur déconnexion :',
                error
            );

            return res.redirect(
                '/admin-vdp'
            );

        }

        res.redirect('/');

    });

});


/* =========================================================
   DASHBOARD
========================================================= */

router.get('/', requireLogin, (req, res) => {

    const role = req.session.admin.role;


    res.render('admin/dashboard', {

        title: 'Administration',

        adminUser: req.session.admin,


        /*
         * ADMIN
         * Peut accéder à tout.
         */

        canEvents:
            canAccess(role, ['evenement']),


        canPrices:
            canAccess(role, ['prix']),


        canTrails:
            canAccess(role, ['patrouille']),


        canJobs:
            canAccess(role, ['carriere']),


        canFAQ:
            canAccess(role, ['admin']),


        // =========================
        // POPUP D'ANNONCE
        // =========================

        canPopupAnnouncement:
            canAccess(role, ['admin'])

    });

});


/* =========================================================
   ÉVÉNEMENTS
========================================================= */


/*
   Page des événements - Admin
*/

router.get(
    '/events',
    requireRole('evenement'),
    async (req, res) => {

        try {

            const events = await Event.find({})
                .sort({
                    createdAt: -1
                });


            res.render(
                'admin/events',
                {

                    title: 'Gestion des événements',

                    events

                }
            );


        } catch (error) {

            console.error(
                'Erreur récupération événements :',
                error
            );


            res.status(500).send(
                'Erreur lors du chargement des événements.'
            );

        }

    }
);


/*
   Création d'un événement
*/

router.post(
    '/events',
    requireRole('evenement'),
    upload.single('image'),

    [

        body('title')
            .trim()
            .notEmpty()
            .withMessage('Le titre est obligatoire.')
            .isLength({
                max: 150
            }),

        body('description')
            .trim()
            .notEmpty()
            .withMessage('La description est obligatoire.')
            .isLength({
                max: 5000
            }),

        body('location')
            .optional()
            .trim()
            .isLength({
                max: 200
            }),

        body('link')
            .optional({ values: 'falsy' })
            .trim()
            .isURL({
                protocols: ['http', 'https'],
                require_protocol: true
            })
            .withMessage('Le lien doit être une URL valide commençant par http:// ou https://')
            .isLength({
                max: 1000
            })

    ],

    async (req, res) => {

        const errors =
            validationResult(req);

        if (!errors.isEmpty()) {

            return res.status(400).send(
                'Les informations de l’événement sont invalides.'
            );

        }

        try {

            let dates = req.body.dates;


            /*
                Toujours transformer en tableau
            */

            if (!Array.isArray(dates)) {

                dates = [dates];

            }


            /*
                SUPPRIMER LES DATES VIDES
            */

            dates = dates.filter(date => {

                return (
                    date &&
                    typeof date === 'string' &&
                    date.trim() !== ''
                );

            });


            /*
                VÉRIFIER QU'IL Y A AU MOINS UNE DATE
            */

            if (dates.length === 0) {

                return res.status(400).send(
                    'Veuillez sélectionner au moins une date.'
                );

            }


            /*
                CONVERSION DES DATES

                On ajoute T00:00:00 pour éviter
                les problèmes de décalage de fuseau horaire.
            */

            const formattedDates = dates
                .map(date => {

                    return new Date(
                        `${date}T00:00:00`
                    );

                })
                .filter(date => {

                    return !isNaN(
                        date.getTime()
                    );

                });


            /*
                VÉRIFIER QUE LES DATES SONT VALIDES
            */

            if (formattedDates.length === 0) {

                return res.status(400).send(
                    'Les dates sélectionnées sont invalides.'
                );

            }


            /*
                SUPPRIMER LES DOUBLONS
            */

            const uniqueDates = [

                ...new Map(

                    formattedDates.map(date => [

                        date.getTime(),

                        date

                    ])

                ).values()

            ];


            /*
                TRIER LES DATES
            */

            uniqueDates.sort(
                (a, b) => a - b
            );


            /*
                IMAGE CLOUDINARY
            */

            let imageUrl = '';


            if (req.file) {

                const result =
                await uploadImageToCloudinary(
                    req.file.buffer,
                    'valleeduparc/events'
                );

                imageUrl =
                result.secure_url;

            }


            /*
                CRÉATION DE L'ÉVÉNEMENT
            */

            await Event.create({

                title:
                    req.body.title,

                description:
                    req.body.description,

                dates:
                    uniqueDates,

                location:
                    req.body.location || '',

                link:
                    req.body.link || '',

                image:
                    imageUrl

            });


            /*
                RETOUR À L'ADMIN
            */

            res.redirect(
                '/admin-vdp/events'
            );


        } catch (error) {

            console.error(
                'Erreur création événement :',
                error
            );


            res.status(500).send(
                'Erreur lors de la création de l’événement.'
            );

        }

    }
);


/*
   Modification d'un événement
*/

router.post(
    '/events/:id',
    requireRole('evenement'),
    upload.single('image'),

    [
        body('title')
            .trim()
            .notEmpty()
            .withMessage('Le titre est obligatoire.')
            .isLength({
                max: 150
            }),

        body('description')
            .trim()
            .notEmpty()
            .withMessage('La description est obligatoire.')
            .isLength({
                max: 5000
            }),

        body('location')
            .optional()
            .trim()
            .isLength({
                max: 200
            }),

        body('link')
            .optional({ values: 'falsy' })
            .trim()
            .isURL({
                protocols: ['http', 'https'],
                require_protocol: true
            })
            .withMessage('Le lien doit être une URL valide commençant par http:// ou https://')
            .isLength({
                max: 1000
            })
    ],

    async (req, res) => {

        const errors = validationResult(req);

        if (!errors.isEmpty()) {

            return res.status(400).send(
                'Les informations de l’événement sont invalides.'
            );

        }

        try {

            /*
                Trouver l'événement
            */

            const event = await Event.findById(
                req.params.id
            );

            if (!event) {

                return res.status(404).send(
                    'Événement introuvable.'
                );

            }


            /*
                Récupération des dates
            */

            let dates = req.body.dates;


            /*
                Toujours transformer en tableau
            */

            if (!Array.isArray(dates)) {

                dates = [dates];

            }


            /*
                Supprimer les dates vides
            */

            dates = dates.filter(date => {

                return (
                    date &&
                    typeof date === 'string' &&
                    date.trim() !== ''
                );

            });


            /*
                Vérifier qu'il reste au moins une date
            */

            if (dates.length === 0) {

                return res.status(400).send(
                    'Veuillez sélectionner au moins une date.'
                );

            }


            /*
                Conversion des dates
            */

            const formattedDates = dates
                .map(date => {

                    return new Date(
                        `${date}T00:00:00`
                    );

                })
                .filter(date => {

                    return !isNaN(
                        date.getTime()
                    );

                });


            /*
                Vérifier les dates
            */

            if (formattedDates.length === 0) {

                return res.status(400).send(
                    'Les dates sélectionnées sont invalides.'
                );

            }


            /*
                Supprimer les doublons
            */

            const uniqueDates = [

                ...new Map(

                    formattedDates.map(date => [

                        date.getTime(),

                        date

                    ])

                ).values()

            ];


            /*
                Trier les dates
            */

            uniqueDates.sort(
                (a, b) => a - b
            );


            /*
                IMAGE
            */

            let imageUrl = event.image || '';


            /*
                Si une nouvelle image est envoyée,
                elle remplace l'ancienne
            */

            if (req.file) {

                const result =
                    await uploadImageToCloudinary(
                        req.file.buffer,
                        'valleeduparc/events'
                    );

                imageUrl =
                    result.secure_url;

            }


            /*
                Mise à jour
            */

            event.title =
                req.body.title;

            event.description =
                req.body.description;

            event.dates =
                uniqueDates;

            event.location =
                req.body.location || '';

            event.link = 
                req.body.link || '';

            event.image =
                imageUrl;


            /*
                Sauvegarder
            */

            await event.save();


            /*
                Retour à la page admin
            */

            res.redirect(
                '/admin-vdp/events'
            );


        } catch (error) {

            console.error(
                'Erreur modification événement :',
                error
            );

            res.status(500).send(
                'Erreur lors de la modification de l’événement.'
            );

        }

    }
);

/*
   Suppression d'un événement
*/

router.post(
    '/events/:id/delete',
    requireRole('evenement'),
    async (req, res) => {

        try {

            await Event.findByIdAndDelete(
                req.params.id
            );


            res.redirect(
                '/admin-vdp/events'
            );


        } catch (error) {

            console.error(
                'Erreur suppression événement :',
                error
            );


            res.status(500).send(
                'Erreur lors de la suppression.'
            );

        }

    }
);


/* =========================================================
   PRIX
========================================================= */


/*
   Menu principal des prix
*/

router.get(
    '/prices',
    requireRole('prix'),
    (req, res) => {

        res.render('admin/prices', {

            title: 'Gestion des prix'

        });

    }
);


/* =========================================================
   PRIX - ABONNEMENTS
========================================================= */


router.get(
    '/prices/abonnements',
    requireRole('prix'),
    async (req, res) => {

        try {

            const prices =
                await SubscriptionPrice.find({})
                    .sort({
                        category: 1,
                        order: 1
                    });


            res.render(
                'admin/price-subscriptions',
                {

                    title: 'Prix abonnements',

                    prices

                }
            );


        } catch (error) {

            console.error(
                'Erreur prix abonnements :',
                error
            );

            res.status(500).send(
                'Erreur lors du chargement des abonnements.'
            );

        }

    }
);


router.post(
    '/prices/abonnements/:id',
    requireRole('prix'),
    async (req, res, next) => {

        try {

            if (req.params.id === 'add') {
                return next();
            }

            const regularPrice =
                req.body.regularPrice === ''
                    ? null
                    : Number(req.body.regularPrice);


            const fdcPrice =
                req.body.fdcPrice === ''
                    ? null
                    : Number(req.body.fdcPrice);


            await SubscriptionPrice.findByIdAndUpdate(

                req.params.id,

                {

                    regularPrice,

                    fdcPrice,

                    isActive:
                        req.body.isActive === 'on'

                }

            );


            res.redirect(
                '/admin-vdp/prices/abonnements'
            );


        } catch (error) {

            console.error(
                'Erreur modification abonnement :',
                error
            );

            res.status(500).send(
                'Erreur lors de la modification du prix.'
            );

        }

    }
);


/* =========================================================
   PRIX - BILLETS
========================================================= */


router.get(
    '/prices/billets',
    requireRole('prix'),
    async (req, res) => {

        try {

            const prices =
                await DailyTicketPrice.find({})
                    .sort({

                        categoryOrder: 1,

                        ticketOrder: 1,

                        ageOrder: 1

                    });


            res.render(
                'admin/price-tickets',
                {

                    title: 'Prix billets',

                    prices

                }
            );


        } catch (error) {

            console.error(
                'Erreur prix billets :',
                error
            );

            res.status(500).send(
                'Erreur lors du chargement des billets.'
            );

        }

    }
);

/* =========================================================
   MODIFICATION D'UN BILLET
========================================================= */

router.post(
    '/prices/billets/:id',
    requireRole('prix'),
    async (req, res, next) => {

        try {

            if (req.params.id === 'add') {
                return next();
            }

            const onlinePrice =
                req.body.onlinePrice === ''
                    ? null
                    : Number(req.body.onlinePrice);


            const counterPrice =
                req.body.counterPrice === ''
                    ? null
                    : Number(req.body.counterPrice);


            await DailyTicketPrice.findByIdAndUpdate(

                req.params.id,

                {

                    onlinePrice,

                    counterPrice,

                    isFree:
                        req.body.isFree === 'on',

                    isActive:
                        req.body.isActive === 'on'

                },

                {
                    new: true
                }

            );


            res.redirect(
                '/admin-vdp/prices/billets'
            );

        } catch (error) {

            console.error(
                'Erreur modification billet :',
                error
            );

            res.status(500).send(
                'Erreur lors de la modification du billet.'
            );

        }

    }
);

/* =========================================================
   AJOUT - ABONNEMENT
========================================================= */

router.post(
    '/prices/abonnements/add',
    requireRole('prix'),
    async (req, res) => {

        try {

            const {
                category,
                ageGroup,
                regularPrice,
                fdcPrice,
                order
            } = req.body;


            if (!category || !ageGroup) {

                return res.redirect(
                    '/admin-vdp/prices/abonnements?error=Veuillez remplir les champs obligatoires.'
                );

            }


            const regular =
                regularPrice === ''
                    ? null
                    : Number(regularPrice);


            const fdc =
                fdcPrice === ''
                    ? null
                    : Number(fdcPrice);


            const displayOrder =
                order === ''
                    ? 0
                    : Number(order);


            if (
                (regular !== null && (!Number.isFinite(regular) || regular < 0)) ||
                (fdc !== null && (!Number.isFinite(fdc) || fdc < 0)) ||
                !Number.isInteger(displayOrder)
            ) {

                return res.redirect(
                    '/admin-vdp/prices/abonnements?error=Les valeurs entrées sont invalides.'
                );

            }


            await SubscriptionPrice.create({

                category: category.trim(),

                ageGroup: ageGroup.trim(),

                regularPrice: regular,

                fdcPrice: fdc,

                order: displayOrder,

                isActive: true

            });


            res.redirect(
                '/admin-vdp/prices/abonnements?success=Abonnement ajouté avec succès.'
            );


        } catch (error) {

            console.error(
                'Erreur ajout abonnement :',
                error
            );

            res.status(500).send(
                'Erreur lors de l’ajout de l’abonnement.'
            );

        }

    }
);


/* =========================================================
   AJOUT - BILLET
========================================================= */

router.post(
    '/prices/billets/add',
    requireRole('prix'),
    async (req, res) => {

        try {

            const {
                category,
                ticketType,
                ageGroup,
                onlinePrice,
                counterPrice,
                categoryOrder,
                ticketOrder,
                ageOrder
            } = req.body;


            if (
                !category ||
                !ticketType ||
                !ageGroup
            ) {

                return res.redirect(
                    '/admin-vdp/prices/billets?error=Veuillez remplir les champs obligatoires.'
                );

            }


            const online =
                onlinePrice === ''
                    ? null
                    : Number(onlinePrice);


            const counter =
                counterPrice === ''
                    ? null
                    : Number(counterPrice);


            const catOrder =
                categoryOrder === ''
                    ? 0
                    : Number(categoryOrder);


            const typeOrder =
                ticketOrder === ''
                    ? 0
                    : Number(ticketOrder);


            const ageOrderValue =
                ageOrder === ''
                    ? 0
                    : Number(ageOrder);


            if (
                (online !== null && (!Number.isFinite(online) || online < 0)) ||
                (counter !== null && (!Number.isFinite(counter) || counter < 0)) ||
                !Number.isInteger(catOrder) ||
                !Number.isInteger(typeOrder) ||
                !Number.isInteger(ageOrderValue)
            ) {

                return res.redirect(
                    '/admin-vdp/prices/billets?error=Les valeurs entrées sont invalides.'
                );

            }


            await DailyTicketPrice.create({

                category: category.trim(),

                ticketType: ticketType.trim(),

                ageGroup: ageGroup.trim(),

                onlinePrice: online,

                counterPrice: counter,

                isFree:
                    req.body.isFree === 'on',

                categoryOrder: catOrder,

                ticketOrder: typeOrder,

                ageOrder: ageOrderValue,

                isActive: true

            });


            res.redirect(
                '/admin-vdp/prices/billets?success=Billet ajouté avec succès.'
            );


        } catch (error) {

            console.error(
                'Erreur ajout billet :',
                error
            );

            res.status(500).send(
                'Erreur lors de l’ajout du billet.'
            );

        }

    }
);


/* =========================================================
   PRIX - COURS
========================================================= */

router.post(
    '/prices/cours/add',

    requireRole('prix'),

    async (req, res) => {

        try {

            await SchoolCourse.create({

                type: req.body.type,

                season:
                    req.body.season || 'regulier',

                title:
                    req.body.title,

                category:
                    req.body.category || '',

                summary:
                    req.body.summary || '',

                description:
                    req.body.description || '',

                details:
                    req.body.details || '',

                duration:
                    req.body.duration || '',

                lessonDuration:
                    req.body.lessonDuration || '',

                schedule:
                    req.body.schedule || '',

                notes:
                    req.body.notes
                        ? req.body.notes
                            .split('\n')
                            .map(note => note.trim())
                            .filter(note => note !== '')
                        : [],


                prices: {

                    regularPrice:
                        req.body.regularPrice !== ''
                            ? Number(req.body.regularPrice)
                            : null,

                    presalePrice:
                        req.body.presalePrice !== ''
                            ? Number(req.body.presalePrice)
                            : null

                },


                priceLabel:
                    req.body.priceLabel || '',

                presalePriceLabel:
                    req.body.presalePriceLabel || '',


                order:
                    req.body.order !== ''
                        ? Number(req.body.order)
                        : 0,


                isActive:
                    req.body.isActive === 'on'

            });


            res.redirect(
                '/admin-vdp/prices/cours'
            );

        } catch (error) {

            console.error(
                'Erreur ajout cours :',
                error
            );

            res.redirect(
                '/admin-vdp/prices/cours?error=add'
            );

        }

    }
);

router.get(
    '/prices/cours',
    requireRole('prix'),
    async (req, res) => {

        try {

            const courses =
                await SchoolCourse.find({})
                    .sort({
                        type: 1,
                        order: 1
                    });


            let settings =
                await SchoolSettings.findOne();


            if (!settings) {

                settings =
                    await SchoolSettings.create({
                        preventeActive: false
                    });

            }


            res.render(
                'admin/price-courses',
                {

                    title: 'Prix cours',

                    courses,

                    preventeActive:
                        settings.preventeActive

                }
            );

        } catch (error) {

            console.error(
                'Erreur prix cours :',
                error
            );

            res.status(500).send(
                'Erreur lors du chargement des cours.'
            );

        }

    }
);


/* =========================================================
   MODIFICATION D'UN COURS
========================================================= */

router.post(
    '/prices/cours/:id',

    requireRole('prix'),

    async (req, res) => {

        try {

            await SchoolCourse.findByIdAndUpdate(

                req.params.id,

                {
                    $set: {

                        // =========================
                        // INFORMATIONS
                        // =========================

                        type:
                            req.body.type,

                        season:
                            req.body.season || 'regulier',

                        title:
                            req.body.title,

                        category:
                            req.body.category || '',

                        summary:
                            req.body.summary || '',

                        description:
                            req.body.description || '',

                        details:
                            req.body.details || '',


                        // =========================
                        // DURÉES
                        // =========================

                        duration:
                            req.body.duration || '',

                        lessonDuration:
                            req.body.lessonDuration || '',

                        schedule:
                            req.body.schedule || '',


                        // =========================
                        // NOTES
                        // =========================

                        notes:
                            req.body.notes
                                ? req.body.notes
                                    .split('\n')
                                    .map(note => note.trim())
                                    .filter(note => note !== '')
                                : [],


                        // =========================
                        // PRIX
                        // =========================

                        'prices.regularPrice':
                            req.body.regularPrice !== ''
                                ? Number(req.body.regularPrice)
                                : null,

                        'prices.presalePrice':
                            req.body.presalePrice !== ''
                                ? Number(req.body.presalePrice)
                                : null,


                        // =========================
                        // LABELS
                        // =========================

                        priceLabel:
                            req.body.priceLabel || '',

                        presalePriceLabel:
                            req.body.presalePriceLabel || '',


                        // =========================
                        // ADMIN
                        // =========================

                        order:
                            req.body.order !== ''
                                ? Number(req.body.order)
                                : 0,

                        isActive:
                            req.body.isActive === 'on'

                    }

                }

            );


            res.redirect(
                '/admin-vdp/prices/cours'
            );

        } catch (error) {

            console.error(
                'Erreur modification cours :',
                error
            );

            res.redirect(
                '/admin-vdp/prices/cours?error=update'
            );

        }

    }
);

router.post(
    '/prices/cours/:id/delete',

    requireRole('prix'),

    async (req, res) => {

        try {

            await SchoolCourse.findByIdAndDelete(
                req.params.id
            );

            res.redirect(
                '/admin-vdp/prices/cours'
            );

        } catch (error) {

            console.error(
                'Erreur suppression cours :',
                error
            );

            res.redirect(
                '/admin-vdp/prices/cours?error=delete'
            );

        }

    }
);

/* =========================================================
   ACTIVER / DÉSACTIVER LA PRÉVENTE
========================================================= */

router.post(
    '/prices/toggle-presale',

    requireRole('prix'),

    async (req, res) => {

        try {

            let settings =
                await SchoolSettings.findOne();


            if (!settings) {

                settings =
                    await SchoolSettings.create({
                        preventeActive: false
                    });

            }


            settings.preventeActive =
                !settings.preventeActive;


            await settings.save();


            res.redirect(
                '/admin-vdp/prices/cours'
            );

        } catch (error) {

            console.error(
                'Erreur changement prévente :',
                error
            );

            res.status(500).send(
                'Erreur lors du changement de la prévente.'
            );

        }

    }
);

/* =========================================================
   PRIX - LOCATION
========================================================= */


router.get(
    '/prices/location',
    requireRole('prix'),
    async (req, res) => {

        try {

            const items =
                await RentalItem.find({})
                    .sort({
                        order: 1
                    });


            res.render(
                'admin/price-rentals',
                {

                    title: 'Prix location',

                    items

                }
            );


        } catch (error) {

            console.error(
                'Erreur prix location :',
                error
            );

            res.status(500).send(
                'Erreur lors du chargement des locations.'
            );

        }

    }
);


router.post(
    '/prices/location/:id',
    requireRole('prix'),
    async (req, res) => {

        try {

            const price =
                req.body.price === ''
                    ? null
                    : Number(req.body.price);


            await RentalItem.findByIdAndUpdate(

                req.params.id,

                {

                    price,

                    isActive:
                        req.body.isActive === 'on'

                }

            );


            res.redirect(
                '/admin-vdp/prices/location'
            );


        } catch (error) {

            console.error(
                'Erreur modification location :',
                error
            );

            res.status(500).send(
                'Erreur lors de la modification du prix.'
            );

        }

    }
);


/* =========================================================
   PATROUILLE / PISTES
========================================================= */


/*
   Affichage des pistes
*/

router.get(
    '/trails',
    requireRole('patrouille'),
    async (req, res) => {

        try {

            const trails =
                await Trail.find({})
                    .sort({
                        trailNumber: 1
                    });


            res.render(
                'admin/trails',
                {

                    title: 'Gestion des pistes',

                    trails

                }
            );


        } catch (error) {

            console.error(
                'Erreur récupération pistes :',
                error
            );

            res.status(500).send(
                'Erreur lors du chargement des pistes.'
            );

        }

    }
);


/*
   IMPORTANT :
   Un seul bouton "Enregistrer"
   sauvegarde toutes les pistes.
*/

router.post(
    '/trails/save',
    requireRole('patrouille'),
    async (req, res) => {

        try {

            const trails =
                await Trail.find({});


            for (const trail of trails) {

                /*
                 * Les valeurs viennent des
                 * select du formulaire.
                 */

                const dayValue =
                    req.body[`day_${trail._id}`];

                const nightValue =
                    req.body[`night_${trail._id}`];


                /*
                 * Si ton select utilise :
                 *
                 * <option value="true">
                 * <option value="false">
                 *
                 * cette conversion fonctionne.
                 */

                const openDay =
                    dayValue === 'true';


                const openNight =
                    nightValue === 'true';


                await Trail.findByIdAndUpdate(

                    trail._id,

                    {

                        openDay,

                        openNight

                    }

                );

            }


            console.log(
                'Toutes les conditions des pistes ont été enregistrées.'
            );


            res.redirect(
                '/admin-vdp/trails'
            );


        } catch (error) {

            console.error(
                'Erreur sauvegarde pistes :',
                error
            );


            res.status(500).send(
                'Erreur lors de la sauvegarde des pistes.'
            );

        }

    }
);


/* =========================================================
   CARRIÈRES
========================================================= */

router.get(
    '/jobs',
    requireRole('carriere'),
    async (req, res) => {

        try {

            const jobs = await Job.find({})
                .sort({
                    createdAt: -1
                });

            res.render(
                'admin/jobs',
                {
                    title: 'Gestion des postes',
                    jobs
                }
            );

        } catch (error) {

            console.error(
                'Erreur récupération postes :',
                error
            );

            res.status(500).send(
                'Erreur lors du chargement des postes.'
            );

        }

    }
);


/* =========================================================
   CRÉATION D'UN POSTE
========================================================= */

router.post(
    '/jobs',
    requireRole('carriere'),
    upload.single('image'),

    [
    body('title')
        .trim()
        .notEmpty()
        .withMessage('Le titre est obligatoire.')
        .isLength({
            max: 150
        }),

    body('department')
        .trim()
        .notEmpty()
        .withMessage('Le département est obligatoire.')
        .isLength({
            max: 150
        }),

    body('summary')
        .trim()
        .notEmpty()
        .withMessage('Le résumé est obligatoire.')
        .isLength({
            max: 1000
        }),

    body('details')
        .optional()
        .isLength({
            max: 10000
        })
],

    async (req, res) => {

        try {

            let imageUrl = null;

            const detailsArray = req.body.details
                ? req.body.details
                    .split('\n')
                    .map(detail => detail.trim())
                    .filter(detail => detail.length > 0)
                : [];


            /*
               Si une image a été envoyée
            */

            if (req.file) {

                const result =
                await uploadImageToCloudinary(
                    req.file.buffer,
                    'valleeduparc/jobs'
                );

                imageUrl =
                result.secure_url;

            }


            /*
               Création du poste
            */

            await Job.create({

                title: req.body.title,

                department: req.body.department,

                summary: req.body.summary,

                details: detailsArray,

                image: imageUrl,

                isActive: req.body.isActive === 'on'

            });


            res.redirect('/admin-vdp/jobs');


        } catch (error) {

            console.error(
                'Erreur création emploi :',
                error
            );

            res.status(500).send(
                'Erreur lors de la création de l’emploi.'
            );

        }

    }
);


/* =========================================================
   MODIFICATION D'UN POSTE
========================================================= */

router.post(
    '/jobs/:id',
    requireRole('carriere'),
    upload.single('image'),

    [
    body('title')
        .trim()
        .notEmpty()
        .withMessage('Le titre est obligatoire.')
        .isLength({
            max: 150
        }),

    body('department')
        .trim()
        .notEmpty()
        .withMessage('Le département est obligatoire.')
        .isLength({
            max: 150
        }),

    body('summary')
        .trim()
        .notEmpty()
        .withMessage('Le résumé est obligatoire.')
        .isLength({
            max: 1000
        }),

    body('details')
        .optional()
        .isLength({
            max: 10000
        })
],

    async (req, res) => {

        try {

            /*
               Transformation des détails.

               Un élément par ligne.
            */

            const detailsArray = req.body.details
                ? req.body.details
                    .split('\n')
                    .map(detail => detail.trim())
                    .filter(detail => detail.length > 0)
                : [];


            /*
               Données à modifier
            */

            const updateData = {

                title: req.body.title,

                department: req.body.department,

                summary: req.body.summary,

                details: detailsArray,

                isActive: req.body.isActive === 'on'

            };


            /*
               Si une nouvelle image est envoyée
            */

            if (req.file) {

                const result =
                await uploadImageToCloudinary(
                    req.file.buffer,
                    'valleeduparc/jobs'
                );

                updateData.image =
                result.secure_url;

            }


            /*
               Mise à jour du poste
            */

            await Job.findByIdAndUpdate(

                req.params.id,

                updateData,

                {
                    new: true
                }

            );


            res.redirect(
                '/admin-vdp/jobs'
            );


        } catch (error) {

            console.error(
                'Erreur modification poste :',
                error
            );

            res.status(500).send(
                'Erreur lors de la modification du poste.'
            );

        }

    }
);


/* =========================================================
   SUPPRESSION D'UN POSTE
========================================================= */

router.post(
    '/jobs/:id/delete',
    requireRole('carriere'),
    async (req, res) => {

        try {

            await Job.findByIdAndDelete(
                req.params.id
            );


            res.redirect(
                '/admin-vdp/jobs'
            );


        } catch (error) {

            console.error(
                'Erreur suppression poste :',
                error
            );

            res.status(500).send(
                'Erreur lors de la suppression du poste.'
            );

        }

    }
);


/* =========================================================
   GESTION DES PROMOTIONS
========================================================= */


/* =========================
   AFFICHER LES PROMOTIONS
========================= */

router.get(
    '/promotions',
    requireRole('admin'),
    async (req, res) => {

        try {

            const promotions = await Promotion.find({})
                .sort({
                    sortOrder: 1,
                    createdAt: -1
                });

            res.render('admin/promotions', {

                title: 'Gestion des promotions',

                promotions

            });

        } catch (error) {

            console.error(
                'Erreur récupération promotions :',
                error
            );

            res.status(500).send(
                'Erreur lors du chargement des promotions.'
            );

        }

    }
);


/* =========================
   AJOUTER UNE PROMOTION
========================= */

router.post(
    '/promotions',
    requireRole('admin'),
    upload.single('image'),

    async (req, res) => {

        try {

            let imageUrl = '';

            // Upload Cloudinary
            if (req.file) {

                const result =
                    await uploadImageToCloudinary(
                        req.file.buffer,
                        'valleeduparc/promotions'
                    );

                imageUrl = result.secure_url;

            }


            // Dates facultatives
            const startDate = req.body.startDate
                ? new Date(`${req.body.startDate}T12:00:00`)
                : null;

            const endDate = req.body.endDate
                ? new Date(`${req.body.endDate}T12:00:00`)
                : null;


            // Vérification des dates
            if (
                (startDate && isNaN(startDate.getTime())) ||
                (endDate && isNaN(endDate.getTime()))
            ) {

                return res.status(400).send(
                    'Date de promotion invalide.'
                );

            }

            if (startDate && endDate && endDate < startDate) {

                return res.status(400).send(
                    'La date de fin doit être après la date de début.'
                );

            }


            // Création
            await Promotion.create({

                title: req.body.title,

                category: req.body.category,

                description: req.body.description || '',

                image: imageUrl,

                startDate,

                endDate,

                schedule: req.body.schedule || '',

                price: req.body.price || '',

                link: req.body.link || '/contact',

                buttonText:
                    req.body.buttonText || 'Nous contacter',

                isActive: req.body.isActive === 'on',

                sortOrder: Number(req.body.sortOrder) || 0

            });


            res.redirect('/admin-vdp/promotions');


        } catch (error) {

            console.error(
                'Erreur création promotion :',
                error
            );

            res.status(500).send(
                'Erreur lors de la création de la promotion.'
            );

        }

    }
);


/* =========================
   MODIFIER UNE PROMOTION
========================= */

router.post(
    '/promotions/:id',
    requireRole('admin'),
    upload.single('image'),

    async (req, res) => {

        try {

            const promotion = await Promotion.findById(
                req.params.id
            );

            if (!promotion) {

                return res.status(404).send(
                    'Promotion introuvable.'
                );

            }


            // Dates facultatives
            const startDate = req.body.startDate
                ? new Date(`${req.body.startDate}T12:00:00`)
                : null;

            const endDate = req.body.endDate
                ? new Date(`${req.body.endDate}T12:00:00`)
                : null;


            // Vérification des dates
            if (
                (startDate && isNaN(startDate.getTime())) ||
                (endDate && isNaN(endDate.getTime()))
            ) {

                return res.status(400).send(
                    'Date de promotion invalide.'
                );

            }

            if (startDate && endDate && endDate < startDate) {

                return res.status(400).send(
                    'La date de fin doit être après la date de début.'
                );

            }


            // Données à modifier
            const updateData = {

                title: req.body.title,

                category: req.body.category,

                description: req.body.description || '',

                startDate,

                endDate,

                schedule: req.body.schedule || '',

                price: req.body.price || '',

                link: req.body.link || '/contact',

                buttonText:
                    req.body.buttonText || 'Nous contacter',

                isActive: req.body.isActive === 'on',

                sortOrder: Number(req.body.sortOrder) || 0

            };


            // Nouvelle image facultative
            if (req.file) {

                const result =
                    await uploadImageToCloudinary(
                        req.file.buffer,
                        'valleeduparc/promotions'
                    );

                updateData.image = result.secure_url;

            }


            // Sauvegarde
            await Promotion.findByIdAndUpdate(

                req.params.id,

                updateData,

                {
                    new: true,
                    runValidators: true
                }

            );


            res.redirect('/admin-vdp/promotions');


        } catch (error) {

            console.error(
                'Erreur modification promotion :',
                error
            );

            res.status(500).send(
                'Erreur lors de la modification de la promotion.'
            );

        }

    }
);


/* =========================
   SUPPRIMER UNE PROMOTION
========================= */

router.post(
    '/promotions/:id/delete',
    requireRole('admin'),

    async (req, res) => {

        try {

            await Promotion.findByIdAndDelete(
                req.params.id
            );


            res.redirect('/admin-vdp/promotions');


        } catch (error) {

            console.error(
                'Erreur suppression promotion :',
                error
            );

            res.status(500).send(
                'Erreur lors de la suppression de la promotion.'
            );

        }

    }
);


/* =========================================================
   FAQ
========================================================= */

/* =========================
   LISTE DES QUESTIONS
========================= */

router.get(
    '/faq',
    requireRole('faq'),
    async (req, res) => {

        try {

            const faqs = await FAQ.find({})
                .sort({
                    category: 1,
                    order: 1
                });

            res.render(
                'admin/faq',
                {
                    title: 'Gestion du FAQ',
                    faqs
                }
            );

        } catch (error) {

            console.error(
                'Erreur récupération FAQ :',
                error
            );

            res.status(500).send(
                'Erreur lors du chargement du FAQ.'
            );

        }

    }
);


/* =========================
   AJOUTER UNE QUESTION
========================= */

router.post(
    '/faq',
    requireRole('faq'),
    async (req, res) => {

        try {

            const {
                category,
                question,
                answer,
                order,
                isActive
            } = req.body;

            // Vérifier les champs obligatoires
            if (
                !category ||
                !question?.trim() ||
                !answer?.trim()
            ) {
                return res.status(400).send(
                    'Veuillez remplir tous les champs obligatoires.'
                );
            }

            // Vérifier la catégorie
            const validCategories = [
                'abonnements',
                'montagne',
                'horaire'
            ];

            if (!validCategories.includes(category)) {
                return res.status(400).send(
                    'La catégorie sélectionnée est invalide.'
                );
            }

            // Vérifier l'ordre d'affichage
            const displayOrder =
                order === '' || order === undefined
                    ? 0
                    : Number(order);

            if (!Number.isInteger(displayOrder)) {
                return res.status(400).send(
                    'L’ordre d’affichage doit être un nombre entier.'
                );
            }

            // Créer la question
            await FAQ.create({
                category,
                question: question.trim(),
                answer: answer.trim(),
                order: displayOrder,
                isActive: isActive === 'on'
            });

            // Retourner à la gestion du FAQ
            return res.redirect(
                '/admin-vdp/faq'
            );

        } catch (error) {

            console.error(
                'Erreur ajout FAQ :',
                error
            );

            return res.status(500).send(
                'Erreur lors de l’ajout de la question au FAQ.'
            );

        }
    }
);



/* =========================
   MODIFIER UNE QUESTION
========================= */

router.post(
    '/faq/:id',
    requireRole('faq'),
    async (req, res) => {

        try {

            await FAQ.findByIdAndUpdate(

                req.params.id,

                {

                    category:
                        req.body.category,

                    question:
                        req.body.question,

                    answer:
                        req.body.answer,

                    order:
                        Number(req.body.order) || 0,

                    isActive:
                        req.body.isActive === 'on'

                },

                {
                    new: true
                }

            );

            res.redirect(
                '/admin-vdp/faq'
            );

        } catch (error) {

            console.error(
                'Erreur modification FAQ :',
                error
            );

            res.status(500).send(
                'Erreur lors de la modification.'
            );

        }

    }
);


/* =========================
   SUPPRIMER UNE QUESTION
========================= */

router.post(
    '/faq/:id/delete',
    requireRole('faq'),
    async (req, res) => {

        try {

            await FAQ.findByIdAndDelete(
                req.params.id
            );

            res.redirect(
                '/admin-vdp/faq'
            );

        } catch (error) {

            console.error(
                'Erreur suppression FAQ :',
                error
            );

            res.status(500).send(
                'Erreur lors de la suppression.'
            );

        }

    }
);

/* =========================================================
   POPUP D'ANNONCE
========================================================= */

router.get(
    '/popup-announcement',

    requireRole('admin'),

    async (req, res) => {

        try {

            const popupAnnouncement =
                await PopupAnnouncement.findOne({})
                    .sort({
                        updatedAt: -1
                    });


            res.render(
                'admin/popup-announcement',
                {

                    title: 'Popup d’annonce',

                    adminUser:
                        req.session.admin,
                    
                        popupAnnouncement,

                        success:
                        req.query.success === '1',

                        error:
                        req.query.error === '1'

                    }
                );

        } catch (error) {

            console.error(
                'Erreur chargement popup :',
                error
            );

            res.redirect('/admin-vdp');

        }

    }
);

router.post(
    '/popup-announcement',

    requireRole('admin'),

    upload.single('image'),

    [

        body('title')
            .trim()
            .notEmpty()
            .withMessage('Le titre est obligatoire.')
            .isLength({
                max: 150
            }),

        body('message')
            .trim()
            .notEmpty()
            .withMessage('Le message est obligatoire.')
            .isLength({
                max: 2000
            })

    ],

    async (req, res) => {

         const errors =
            validationResult(req);

        if (!errors.isEmpty()) {

            return res.redirect(
                '/admin-vdp/popup-announcement?error=1'
            );

        }

        try {

            const {
                title,
                message,
                isActive,
                buttonText,
                buttonLink
            } = req.body;


            /* =================================================
               VALIDATION DE BASE
            ================================================= */

            if (
                !title ||
                !message
            ) {

                return res.redirect(
                    '/admin-vdp/popup-announcement?error=1'
                );

            }


            let popupAnnouncement =
                await PopupAnnouncement
                    .findOne({})
                    .sort({
                        updatedAt: -1
                    });


            const data = {

                title:
                title.trim(),

                message:
                message.trim(),

                buttonText:
                buttonText?.trim() || '',

                buttonLink:
                buttonLink?.trim() || '',

                isActive:
                isActive === 'on'

            };


            /* =================================================
               IMAGE CLOUDINARY
            ================================================= */

            if (req.file) {

                const result =
                    await uploadImageToCloudinary(

                        req.file.buffer,

                        'valleeduparc/popups'

                    );


                data.imageUrl =
                    result.secure_url;

            }


            /* =================================================
               UPDATE
            ================================================= */

            if (popupAnnouncement) {

                await PopupAnnouncement.findByIdAndUpdate(

                    popupAnnouncement._id,

                    data,

                    {
                        new: true
                    }

                );

            }

            /* =================================================
               CREATE
            ================================================= */

            else {

                await PopupAnnouncement.create(
                    data
                );

            }


            res.redirect(
                '/admin-vdp/popup-announcement?success=1'
            );

        } catch (error) {

            console.error(
                'Erreur sauvegarde popup :',
                error
            );

            res.redirect(
                '/admin-vdp/popup-announcement?error=1'
            );

        }

    }
);



/* =========================================================
   GESTION DES HORAIRES
========================================================= */

// Afficher la gestion des horaires
router.get(
    '/horaires',
    requireRole('admin'),
    async (req, res) => {
        try {
            let schedule = await Schedule.findOne({
                key: 'main'
            });

            if (!schedule) {
                schedule = await Schedule.create({
                    key: 'main',
                    sections: [
                        {
                            title: 'Horaire saison',
                            period: '',
                            entries: []
                        },
                        {
                            title: 'Horaire des fêtes',
                            period: '',
                            entries: []
                        },
                        {
                            title: 'Horaire relâche',
                            period: '',
                            entries: []
                        }
                    ]
                });
            }

            res.render('admin/schedules', {
                title: 'Gestion des horaires',
                schedule,
                success: req.query.success === '1',
                error: req.query.error === '1'
            });

        } catch (error) {
            console.error(
                'Erreur chargement horaires admin :',
                error
            );

            res.status(500).send(
                'Erreur lors du chargement des horaires.'
            );
        }
    }
);


// Enregistrer UNE section à la fois
router.post(
    '/horaires/:sectionIndex',
    requireRole('admin'),
    async (req, res) => {
        try {
            const sectionIndex = Number(req.params.sectionIndex);

            if (
                !Number.isInteger(sectionIndex) ||
                sectionIndex < 0 ||
                sectionIndex > 2
            ) {
                throw new Error('Section invalide.');
            }

            const section = req.body;

            let entries = section.entries || [];

            if (!Array.isArray(entries)) {
                entries = [entries];
            }

            const formattedEntries = entries.map(entry => {
                const closed = entry.closed === 'true';
                const isSeason = sectionIndex === 0;

                if (isSeason && !entry.day) {
                    throw new Error(
                        'Un jour de semaine est obligatoire.'
                    );
                }

                if (!isSeason && !entry.date) {
                    throw new Error(
                        'Une date est obligatoire.'
                    );
                }

                if (
                    !closed &&
                    (!entry.openTime || !entry.closeTime)
                ) {
                    throw new Error(
                        'Les heures sont obligatoires.'
                    );
                }

                return {
                    day: isSeason ? entry.day : '',
                    date: isSeason ? '' : entry.date,
                    openTime: closed ? '' : entry.openTime,
                    closeTime: closed ? '' : entry.closeTime,
                    closed
                };
            });

            if (!section.title || !section.title.trim()) {
                throw new Error('Le titre est obligatoire.');
            }

            const schedule = await Schedule.findOne({
                key: 'main'
            });

            if (!schedule) {
                throw new Error('Horaire introuvable.');
            }

            // Modifier uniquement la section sélectionnée
            schedule.sections[sectionIndex].title =
                section.title.trim();

            schedule.sections[sectionIndex].period =
                (section.period || '').trim();

            schedule.sections[sectionIndex].entries =
                formattedEntries;

            await schedule.save();

            res.redirect(
                '/admin-vdp/horaires?success=1'
            );

        } catch (error) {
            console.error(
                'Erreur sauvegarde horaire :',
                error
            );

            res.redirect(
                '/admin-vdp/horaires?error=1'
            );
        }
    }
);



/* =========================================================
   EXPORT
========================================================= */

module.exports = router;