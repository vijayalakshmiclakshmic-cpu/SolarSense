const router = require('express').Router();
const c = require('../controllers/reportController');

router.get('/performance', c.performance);
router.get('/performance.csv', c.performanceCSV);
router.get('/faults.csv', c.faultsCSV);
router.get('/daily.csv', c.dailyCSV);
router.get('/readings.csv', c.readingsCSV);

module.exports = router;
