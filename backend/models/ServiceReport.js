const mongoose = require('mongoose');

/** Relatório padronizado de um serviço feito no colégio. Depois de finalizado não muda mais. */
const serviceReportSchema = new mongoose.Schema({
    number: { type: String, required: true, unique: true },                     // RS-2026-0001
    type: { type: String, required: true },
    title: { type: String, default: '' },
    status: { type: String, enum: ['Rascunho', 'Finalizado', 'Cancelado'], default: 'Rascunho' },
    serviceDate: { type: Date },
    nextDate: { type: Date },
    place: String, follower: String,
    company: String, companyDoc: String, technician: String, technicianDoc: String, phone: String,
    invoice: String, certificate: String,
    cost: { type: Number, default: 0, min: 0 },
    summary: String,
    checklist: [{ _id: false, item: String, result: String, note: String }],
    items: [{ _id: false, date: Date, identification: String, location: String, description: String, service: String, result: String, note: String }],
    pendings: [{ _id: false, description: String, priority: String, deadline: Date, done: Boolean }],
    photos: [{ _id: false, image: String, caption: String }],
    plans: [{ _id: false, name: String, w: Number, h: Number,
        rooms: [{ _id: false, name: String, kind: String, x: Number, y: Number, w: Number, h: Number, dx: Number, dy: Number }],
        units: [{ _id: false, tag: String, x: Number, y: Number, done: Boolean }] }],
    signerName: String,
    technicianSignature: String,
    schoolSignature: String,
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    createdByName: { type: String, default: '' },
    finalizedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    finalizedAt: Date,
    cancelledAt: Date,
    cancelReason: String,
}, { timestamps: true });

serviceReportSchema.index({ type: 1, serviceDate: -1 });

module.exports = mongoose.model('ServiceReport', serviceReportSchema);
