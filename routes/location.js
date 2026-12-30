
const express = require('express');
const router = express.Router();
const axios = require('axios');
const nodemailer = require('nodemailer');

const RentalItem = require('../models/RentalItem');
const RentalOrder = require('../models/RentalOrder');

// Protège le contenu des champs saisis dans le formulaire avant insertion dans le HTML.
function escapeHtml(value) {
    return String(value ?? 'Non précisé').replace(/[&<>\"']/g, character => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '\"': '&quot;',
        "'": '&#39;'
    })[character]);
}

/* =========================
   CONFIGURATION SMTP
   MAILERSEND
========================= */

const transporter = nodemailer.createTransport({
    host: 'smtp.mailersend.net',
    port: 2525,
    secure: false,
    requireTLS: true,

    auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
    },

    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 30000
});


/* =========================
   FORMULAIRE DE LOCATION
========================= */

router.get('/', async (req, res) => {

    try {

        const rentalItems = await RentalItem
            .find({
                isActive: true
            })
            .sort({
                category: 1,
                subCategory: 1,
                name: 1
            });

        const groupedItems = {};

        rentalItems.forEach(item => {

            const category =
                item.category || 'Autres';

            if (!groupedItems[category]) {
                groupedItems[category] = [];
            }

            groupedItems[category].push(item);

        });

        res.render(
            'service/location-form',
            {
                title: "Formulaire de location",

                returnUrl:
                    req.query.returnUrl ||
                    '/location',

                groupedItems
            }
        );

    } catch (error) {

        console.error(
            'Erreur formulaire location :',
            error
        );

        res.status(500).send(
            'Erreur lors du chargement du formulaire de location.'
        );

    }

});


/* =========================
   CHECKOUT
========================= */

router.post('/checkout', async (req, res) => {

    try {

        const selectedItems =
            req.body.items || {};

        const orderItems = [];

        let total = 0;

        /* =========================
           CALCUL DES ARTICLES
        ========================= */

        for (
            const itemId of Object.keys(selectedItems)
        ) {

            const quantity =
                parseInt(selectedItems[itemId]) || 0;

            if (quantity > 0) {

                const item =
                    await RentalItem.findById(itemId);

                if (
                    item &&
                    item.isActive
                ) {

                    const subtotal =
                        item.price * quantity;

                    total += subtotal;

                    orderItems.push({

                        itemId: item._id,
                        name: item.name,
                        price: item.price,
                        quantity,
                        subtotal

                    });

                }

            }

        }


        /* =========================
           CALCUL DES TAXES
        ========================= */

        const subtotal = total;

        const tps =
            subtotal * 0.05;

        const tvq =
            subtotal * 0.09975;

        const taxes =
            tps + tvq;

        total =
            subtotal + taxes;


        /* =========================
           VALIDATION
        ========================= */

        if (total <= 0) {

            return res.redirect(
                '/location-form?error=items'
            );

        }


        /* =========================
           CRÉATION COMMANDE
        ========================= */

        const order =
            await RentalOrder.create({

                ...req.body,

                items: orderItems,

                subtotal,
                tps,
                tvq,
                taxes,
                total,

                status: 'pending'

            });


        /* =========================
           ENVIRONNEMENT MONERIS
        ========================= */

        const isProd =
            process.env.MONERIS_ENV === 'prod';

        const monerisUrl =
            isProd
                ? 'https://gateway.moneris.com/chkt/request/request.php'
                : 'https://gatewayt.moneris.com/chkt/request/request.php';


        /* =========================
           PRELOAD MONERIS
        ========================= */

        const response =
            await axios.post(
                monerisUrl,
                {

                    store_id:
                        process.env.MONERIS_STORE_ID,

                    api_token:
                        process.env.MONERIS_API_TOKEN,

                    checkout_id:
                        process.env.MONERIS_CHECKOUT_ID,

                    txn_total:
                        total.toFixed(2),

                    environment:
                        isProd ? 'prod' : 'qa',

                    action: 'preload',
                    language: 'fr',

                    order_no:
                        order._id.toString()

                }
            );

        const ticket =
            response.data?.response?.ticket;

        if (!ticket) {

            console.log(
                'Réponse Moneris :',
                response.data
            );

            throw new Error(
                'Aucun ticket Moneris reçu.'
            );

        }


        /* =========================
           SAUVEGARDE DU TICKET
        ========================= */

        order.monerisTicket = ticket;

        await order.save();


        /* =========================
           PAGE DE PAIEMENT
        ========================= */

        res.render(
            'service/location-payment',
            {

                title: 'Paiement location',

                ticket,
                order,

                monerisEnv:
                    isProd ? 'prod' : 'qa',

                hideFooter: true,
                hideConditionsPopup: true

            }
        );

    } catch (error) {

        console.error(
            'Erreur Moneris preload :',
            error.response?.data ||
            error.message
        );

        res.redirect(
            '/location-form?error=payment'
        );

    }

});


/* =========================
   CONFIRMATION DE PAIEMENT
========================= */

router.get('/confirmation', async (req, res) => {

    try {

        const { ticket } = req.query;

        if (!ticket) {

            return res.redirect(
                '/location-form?error=confirmation'
            );

        }


        /* =========================
           RECHERCHE COMMANDE
        ========================= */

        const order =
            await RentalOrder.findOne({
                monerisTicket: ticket
            });

        if (!order) {

            return res
                .status(404)
                .send('Commande introuvable.');

        }


        const isProd =
            process.env.MONERIS_ENV === 'prod';

        const monerisUrl =
            isProd
                ? 'https://gateway.moneris.com/chkt/request/request.php'
                : 'https://gatewayt.moneris.com/chkt/request/request.php';


        /* =========================
           RÉCUPÉRATION DU REÇU
        ========================= */

        const response =
            await axios.post(
                monerisUrl,
                {

                    store_id:
                        process.env.MONERIS_STORE_ID,

                    api_token:
                        process.env.MONERIS_API_TOKEN,

                    checkout_id:
                        process.env.MONERIS_CHECKOUT_ID,

                    ticket,

                    environment:
                        isProd ? 'prod' : 'qa',

                    action: 'receipt'

                }
            );


        /* =========================
           SAUVEGARDE PAIEMENT
        ========================= */

        order.paymentReceipt = response.data;
        order.status = 'paid';

        await order.save();


        /* =========================
           ENVOI DES COURRIELS
           SUIVI INDÉPENDANT
        ========================= */


        /* =========================
           1. COURRIEL AU CLIENT
        ========================= */

        if (!order.emailSent) {

            try {

                if (!order.email) {
                    throw new Error(
                        'Adresse courriel du client manquante.'
                    );
                }

                await transporter.sendMail({

                    from:
                        `"Vallée du Parc" <${process.env.SMTP_USER}>`,

                    to: order.email,

                    subject:
                        'Confirmation de votre location - Vallée du Parc',

                    html: `

                        <h2>
                            Bonjour ${order.nom || ''},
                        </h2>

                        <p>
                            Nous avons bien reçu votre réservation
                            de location.
                        </p>

                        <h3>
                            Détails de votre commande
                        </h3>

                        <p>
                            <strong>Numéro de commande :</strong>
                            ${order._id}
                        </p>

                        <table style="width:100%; border-collapse:collapse;">

                            <thead>
                                <tr>
                                    <th style="text-align:left; padding:8px;">
                                        Article
                                    </th>

                                    <th style="text-align:center; padding:8px;">
                                        Quantité
                                    </th>

                                    <th style="text-align:right; padding:8px;">
                                        Total
                                    </th>
                                </tr>
                            </thead>

                            <tbody>

                                ${order.items.map(item => `

                                    <tr>
                                        <td style="padding:8px;">
                                            ${item.name}
                                        </td>

                                        <td style="text-align:center; padding:8px;">
                                            ${item.quantity}
                                        </td>

                                        <td style="text-align:right; padding:8px;">
                                            ${Number(item.subtotal).toFixed(2)} $
                                        </td>
                                    </tr>

                                `).join('')}

                            </tbody>

                        </table>

                        <hr>

                        <p>
                            <strong>Sous-total :</strong>
                            ${Number(order.subtotal).toFixed(2)} $
                        </p>

                        <p>
                            <strong>TPS :</strong>
                            ${Number(order.tps).toFixed(2)} $
                        </p>

                        <p>
                            <strong>TVQ :</strong>
                            ${Number(order.tvq).toFixed(2)} $
                        </p>

                        <h3>
                            Total payé :
                            ${Number(order.total).toFixed(2)} $
                        </h3>

                        <p>
                            Merci d'avoir choisi
                            <strong>Vallée du Parc</strong>.
                        </p>

                    `

                });

                order.emailSent = true;

                await order.save();

                console.log(
                    `Courriel client envoyé : ${order.email}`
                );

            } catch (emailError) {

                console.error(
                    'Erreur courriel client :',
                    emailError.message
                );

            }

        }


        /* =================================================
           2. COURRIEL À LA STATION
           
           MODIFICATION PRINCIPALE :
           AJOUT DES INFORMATIONS COMPLÈTES DU PARTICIPANT
        ================================================= */

        if (!order.stationEmailSent) {

            try {

                const stationEmail =
                    process.env.FORM_RECEIVER_LOCATION;

                if (!stationEmail) {
                    throw new Error(
                        'FORM_RECEIVER_LOCATION non configurée.'
                    );
                }


                /* =========================
                   ARTICLES RÉSERVÉS
                ========================= */

                const itemsHtml =
                    (order.items || []).map(item => `

                        <tr>

                            <td style="padding:10px; border-bottom:1px solid #ddd;">
                                ${escapeHtml(item.name)}
                            </td>

                            <td style="padding:10px; text-align:center; border-bottom:1px solid #ddd;">
                                ${escapeHtml(item.quantity)}
                            </td>

                            <td style="padding:10px; text-align:right; border-bottom:1px solid #ddd;">
                                ${Number(item.subtotal || 0).toFixed(2)} $
                            </td>

                        </tr>

                    `).join('');


                /* =========================
                   ENVOI COURRIEL STATION
                ========================= */

                await transporter.sendMail({

                    from:
                        `"Site Vallée du Parc" <${process.env.SMTP_USER}>`,

                    to: stationEmail,

                    replyTo: order.email,

                    subject:
                        `Nouvelle location - ${order.nom || 'Client'} - ${order.dateLocation || ''}`,

                    html: `

                        <div style="font-family:Arial,sans-serif; color:#222; max-width:700px;">

                            <h2 style="color:#24527a;">
                                Nouvelle réservation de location
                            </h2>

                            <p>
                                <strong>Numéro de commande :</strong>
                                ${escapeHtml(order._id)}
                            </p>


                            <!-- COORDONNÉES DU CLIENT -->

                            <h3 style="border-bottom:1px solid #ddd; padding-bottom:6px;">
                                Coordonnées du client
                            </h3>

                            <p>
                                <strong>Nom :</strong>
                                ${escapeHtml(order.nom)}
                            </p>

                            <p>
                                <strong>Courriel :</strong>
                                ${escapeHtml(order.email)}
                            </p>

                            <p>
                                <strong>Téléphone :</strong>
                                ${escapeHtml(order.telephone)}
                            </p>


                            <!-- DÉTAILS DE LA RÉSERVATION -->

                            <h3 style="border-bottom:1px solid #ddd; padding-bottom:6px;">
                                Détails de la réservation
                            </h3>

                            <p>
                                <strong>Date de location :</strong>
                                ${escapeHtml(order.dateLocation)}
                            </p>

                            <p>
                                <strong>Type d'équipement :</strong>
                                ${escapeHtml(order.typeEquipement)}
                            </p>

                            <p>
                                <strong>Période :</strong>
                                ${escapeHtml(order.periode)}
                            </p>

                            <p>
                                <strong>Heure d'arrivée :</strong>
                                ${escapeHtml(order.heureArrivee)}
                            </p>


                            <!-- INFORMATIONS DU PARTICIPANT -->

                            <h3 style="border-bottom:1px solid #ddd; padding-bottom:6px;">
                                Informations du participant — préparation de l'équipement
                            </h3>

                            <table style="width:100%; border-collapse:collapse;">

                                <tbody>

                                    <tr>
                                        <td style="padding:7px; border-bottom:1px solid #eee;">
                                            <strong>Âge</strong>
                                        </td>

                                        <td style="padding:7px; border-bottom:1px solid #eee;">
                                            ${escapeHtml(order.age)} ans
                                        </td>
                                    </tr>

                                    <tr>
                                        <td style="padding:7px; border-bottom:1px solid #eee;">
                                            <strong>Date de naissance</strong>
                                        </td>

                                        <td style="padding:7px; border-bottom:1px solid #eee;">
                                            ${escapeHtml(order.dateNaissance)}
                                        </td>
                                    </tr>

                                    <tr>
                                        <td style="padding:7px; border-bottom:1px solid #eee;">
                                            <strong>Sexe</strong>
                                        </td>

                                        <td style="padding:7px; border-bottom:1px solid #eee;">
                                            ${escapeHtml(order.sexe)}
                                        </td>
                                    </tr>

                                    <tr>
                                        <td style="padding:7px; border-bottom:1px solid #eee;">
                                            <strong>Grandeur</strong>
                                        </td>

                                        <td style="padding:7px; border-bottom:1px solid #eee;">
                                            ${escapeHtml(order.grandeur)}
                                        </td>
                                    </tr>

                                    <tr>
                                        <td style="padding:7px; border-bottom:1px solid #eee;">
                                            <strong>Poids</strong>
                                        </td>

                                        <td style="padding:7px; border-bottom:1px solid #eee;">
                                            ${escapeHtml(order.poids)} lb
                                        </td>
                                    </tr>

                                    <tr>
                                        <td style="padding:7px; border-bottom:1px solid #eee;">
                                            <strong>Pointure</strong>
                                        </td>

                                        <td style="padding:7px; border-bottom:1px solid #eee;">
                                            ${escapeHtml(order.pointure)}
                                        </td>
                                    </tr>

                                    <tr>
                                        <td style="padding:7px; border-bottom:1px solid #eee;">
                                            <strong>Niveau</strong>
                                        </td>

                                        <td style="padding:7px; border-bottom:1px solid #eee;">
                                            ${escapeHtml(order.niveau)}
                                        </td>
                                    </tr>

                                </tbody>

                            </table>


                            <!-- ARTICLES RÉSERVÉS -->

                            <h3 style="border-bottom:1px solid #ddd; padding-bottom:6px;">
                                Articles réservés
                            </h3>

                            <table style="width:100%; border-collapse:collapse;">

                                <thead>

                                    <tr style="background:#f2f2f2;">

                                        <th style="padding:10px; text-align:left;">
                                            Article
                                        </th>

                                        <th style="padding:10px; text-align:center;">
                                            Quantité
                                        </th>

                                        <th style="padding:10px; text-align:right;">
                                            Total
                                        </th>

                                    </tr>

                                </thead>

                                <tbody>

                                    ${itemsHtml || '<tr><td colspan="3" style="padding:10px;">Aucun article indiqué</td></tr>'}

                                </tbody>

                            </table>


                            <!-- PAIEMENT -->

                            <h3 style="border-bottom:1px solid #ddd; padding-bottom:6px;">
                                Paiement
                            </h3>

                            <p>
                                <strong>Sous-total :</strong>
                                ${Number(order.subtotal || 0).toFixed(2)} $
                            </p>

                            <p>
                                <strong>TPS :</strong>
                                ${Number(order.tps || 0).toFixed(2)} $
                            </p>

                            <p>
                                <strong>TVQ :</strong>
                                ${Number(order.tvq || 0).toFixed(2)} $
                            </p>

                            <h3>
                                Total payé :
                                ${Number(order.total || 0).toFixed(2)} $
                            </h3>

                            <p style="font-size:12px; color:#666;">
                                Courriel automatique envoyé par le site de Vallée du Parc.
                            </p>

                        </div>

                    `

                });


                order.stationEmailSent = true;

                await order.save();

                console.log(
                    `Courriel station envoyé : ${stationEmail}`
                );

            } catch (emailError) {

                console.error(
                    'Erreur courriel station :',
                    emailError.message
                );

            }

        }


        /* =========================
           PAGE CONFIRMATION
        ========================= */

        res.render(
            'service/location-confirmation',
            {

                title: 'Confirmation location',

                order

            }
        );


    } catch (error) {

        console.error(
            'Erreur confirmation Moneris :',
            error.response?.data ||
            error.message
        );

        res.redirect(
            '/location-form?error=confirmation'
        );

    }

});


module.exports = router;
