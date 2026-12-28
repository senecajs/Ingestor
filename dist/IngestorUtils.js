"use strict";
/* Copyright (c) 2024 Seneca contributors, MIT License */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.detectKind = detectKind;
exports.hashContent = hashContent;
exports.findOrCreateDoc = findOrCreateDoc;
exports.saveIfNotExists = saveIfNotExists;
const path_1 = __importDefault(require("path"));
const crypto_1 = __importDefault(require("crypto"));
// Kinds that the handlers for docx and xlsx also read: templates, and files
// with macros.
const HANDLED_AS = new Map([
    ['docm', 'docx'],
    ['dotx', 'docx'],
    ['dotm', 'docx'],
    ['xlsm', 'xlsx'],
    ['xltx', 'xlsx'],
    ['xltm', 'xlsx'],
]);
// The kind of a file, from its content. The extension of its name decides
// only when the content does not: for text, and for cfb, the container that
// .doc, .xls, .ppt and .msg files share.
async function detectKind(filename, content) {
    var _a;
    const { fileTypeFromBuffer } = require('file-type');
    const detected = (_a = (await fileTypeFromBuffer(content))) === null || _a === void 0 ? void 0 : _a.ext;
    if (detected && 'cfb' !== detected) {
        return HANDLED_AS.get(detected) || detected;
    }
    const ext = path_1.default.extname(filename).slice(1).toLowerCase();
    return ext || detected || 'unknown';
}
function hashContent(content) {
    return crypto_1.default.createHash('sha256').update(content).digest('hex');
}
async function findOrCreateDoc(seneca, filename, content, kind) {
    const hash = hashContent(content);
    const existing = await seneca.entity('ingest/doc').list$({ filename, hash });
    if (existing.length > 0 && 'done' === existing[0].status) {
        return { doc: existing[0], alreadyDone: true };
    }
    const doc = existing.length > 0
        ? existing[0]
        : await seneca
            .entity('ingest/doc')
            .make$()
            .data$({ filename, hash, kind, status: 'processing' })
            .save$();
    return { doc, alreadyDone: false };
}
async function saveIfNotExists(seneca, entityType, query, data) {
    const existing = await seneca.entity(entityType).list$(query);
    if (existing.length === 0) {
        await seneca.entity(entityType).make$().data$(data).save$();
    }
}
//# sourceMappingURL=IngestorUtils.js.map