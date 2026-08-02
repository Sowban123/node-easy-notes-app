const Note = require('../models/note.model.js');

const normalizeTags = (tags) => {
    if (tags === undefined) return [];
    if (!Array.isArray(tags) || tags.some(tag => typeof tag !== 'string')) return null;
    return [...new Set(tags.map(tag => tag.trim().toLowerCase()).filter(Boolean))];
};

const buildNotePayload = (body) => {
    const tags = normalizeTags(body.tags);
    return tags === null ? null : { title: body.title || "Untitled Note", content: body.content, tags };
};

// Create and Save a new Note
exports.create = (req, res) => {
    // Validate request
    if(!req.body.content) {
        return res.status(400).send({
            message: "Note content can not be empty"
        });
    }

    const payload = buildNotePayload(req.body);
    if (!payload) return res.status(400).send({ message: "Tags must be an array of strings" });

    // Create a Note
    const note = new Note(payload);

    // Save Note in the database
    return note.save()
    .then(data => {
        res.send(data);
    }).catch(err => {
        res.status(500).send({
            message: err.message || "Some error occurred while creating the Note."
        });
    });
};

// Retrieve and return all notes from the database.
exports.findAll = (req, res) => {
    const { q, tags, sortBy = 'updatedAt', order = 'desc' } = req.query;
    const allowedSortFields = ['createdAt', 'updatedAt', 'title'];
    if (!allowedSortFields.includes(sortBy) || !['asc', 'desc'].includes(order)) return res.status(400).send({ message: "Invalid sortBy or order parameter" });
    const query = {};
    if (q && q.trim()) {
        const expression = new RegExp(q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        query.$or = [{ title: expression }, { content: expression }];
    }
    if (tags) {
        const requestedTags = tags.split(',').map(tag => tag.trim().toLowerCase()).filter(Boolean);
        if (requestedTags.length) query.tags = { $all: requestedTags };
    }
    return Note.find(query).sort({ [sortBy]: order === 'asc' ? 1 : -1 })
    .then(notes => {
        res.send(notes);
    }).catch(err => {
        res.status(500).send({
            message: err.message || "Some error occurred while retrieving notes."
        });
    });
};

// Find a single note with a noteId
exports.findOne = (req, res) => {
    Note.findById(req.params.noteId)
    .then(note => {
        if(!note) {
            return res.status(404).send({
                message: "Note not found with id " + req.params.noteId
            });            
        }
        res.send(note);
    }).catch(err => {
        if(err.kind === 'ObjectId') {
            return res.status(404).send({
                message: "Note not found with id " + req.params.noteId
            });                
        }
        return res.status(500).send({
            message: "Error retrieving note with id " + req.params.noteId
        });
    });
};

// Update a note identified by the noteId in the request
exports.update = (req, res) => {
    // Validate Request
    if(!req.body.content) {
        return res.status(400).send({
            message: "Note content can not be empty"
        });
    }

    const payload = buildNotePayload(req.body);
    if (!payload) return res.status(400).send({ message: "Tags must be an array of strings" });

    // Find note and update it with the request body
    return Note.findByIdAndUpdate(req.params.noteId, payload, {new: true, runValidators: true})
    .then(note => {
        if(!note) {
            return res.status(404).send({
                message: "Note not found with id " + req.params.noteId
            });
        }
        res.send(note);
    }).catch(err => {
        if(err.kind === 'ObjectId') {
            return res.status(404).send({
                message: "Note not found with id " + req.params.noteId
            });                
        }
        return res.status(500).send({
            message: "Error updating note with id " + req.params.noteId
        });
    });
};

// Delete a note with the specified noteId in the request
exports.delete = (req, res) => {
    Note.findByIdAndRemove(req.params.noteId)
    .then(note => {
        if(!note) {
            return res.status(404).send({
                message: "Note not found with id " + req.params.noteId
            });
        }
        res.send({message: "Note deleted successfully!"});
    }).catch(err => {
        if(err.kind === 'ObjectId' || err.name === 'NotFound') {
            return res.status(404).send({
                message: "Note not found with id " + req.params.noteId
            });                
        }
        return res.status(500).send({
            message: "Could not delete note with id " + req.params.noteId
        });
    });
};
