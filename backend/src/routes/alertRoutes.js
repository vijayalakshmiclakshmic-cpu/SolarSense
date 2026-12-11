const router = require('express').Router();
const c = require('../controllers/alertController');

router.get('/', c.list);
router.patch('/read-all', c.markAllRead);
router.patch('/:id/read', c.markRead);

module.exports = router;
