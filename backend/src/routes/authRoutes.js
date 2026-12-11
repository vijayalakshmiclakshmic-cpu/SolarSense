const router = require('express').Router();
const c = require('../controllers/authController');
const { protect } = require('../middleware/auth');
const { validateRegister } = require('../middleware/validate');

router.post('/register', validateRegister, c.register);
router.post('/login', c.login);
router.get('/me', protect, c.me);

module.exports = router;
