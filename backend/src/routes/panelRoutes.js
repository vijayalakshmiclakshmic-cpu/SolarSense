const router = require('express').Router();
const c = require('../controllers/panelController');
const { validatePanel } = require('../middleware/validate');

router.route('/').get(c.list).post(validatePanel, c.create);
router.route('/:id').get(c.get).put(c.update).delete(c.remove);

module.exports = router;
