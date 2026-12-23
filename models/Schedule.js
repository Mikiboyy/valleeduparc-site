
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
                            day: {
                                type: String,
                                default: ''
                            },

                            date: {
                                type: String,
                                required: true
                            },

                            openTime: {
                                type: String,
                                default: ''
                            },

                            closeTime: {
                                type: String,
                                default: ''
                            },

                            closed: {
                                type: Boolean,
                                default: false
                            }
                        }
                    ]
                }
            ],
        }
    },
    {
        timestamps: true
    }
);

module.exports =
    mongoose.models.Schedule ||
    mongoose.model('Schedule', scheduleSchema);
