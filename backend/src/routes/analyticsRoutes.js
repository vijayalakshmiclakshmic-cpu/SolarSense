const router = require('express').Router();
const c = require('../controllers/analyticsController');

router.get('/summary', c.summary);
router.get('/trend', c.trend);
router.get('/forecast', c.forecast);
router.get('/weather', c.weather);
router.get('/financial', c.financial);
router.get('/panels', c.panels);

module.exports = router;
