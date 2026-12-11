const router = require('express').Router();
const c = require('../controllers/maintenanceController');
const { validateMaintenance } = require('../middleware/validate');

router.get('/recommendations', c.recommendations);
router.get('/reminders', c.reminders);
router.route('/').get(c.list).post(validateMaintenance, c.create);
router.get('/:id/verification', c.verification);
router.route('/:id').put(c.update).delete(c.remove);

module.exports = router;
