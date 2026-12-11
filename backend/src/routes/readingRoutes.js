const router = require('express').Router();
const c = require('../controllers/readingController');
const { validateReading } = require('../middleware/validate');

router.route('/').get(c.list).post(validateReading, c.create);
router.post('/import', c.importCSV);
router.delete('/:id', c.remove);

module.exports = router;
