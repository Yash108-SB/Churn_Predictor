import express from 'express';
import cors from 'cors';
import { MongoClient } from 'mongodb';

const app = express();
const PORT = process.env.PORT || 3001;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017';
const DB_NAME = process.env.DB_NAME || 'ecommerce';
const COLLECTION = process.env.COLLECTION || 'churn_predictions';

app.use(cors());
app.use(express.json());

let db;
let collection;

async function connectDB() {
  const client = new MongoClient(MONGO_URI);
  await client.connect();
  db = client.db(DB_NAME);
  collection = db.collection(COLLECTION);
  console.log(`Connected to MongoDB: ${DB_NAME}.${COLLECTION}`);
}

// ── KPI Summary ──
app.get('/api/kpis', async (req, res) => {
  try {
    const totalCustomers = await collection.countDocuments();
    const churnedCustomers = await collection.countDocuments({ PredictedChurn: 1 });
    const nonChurned = totalCustomers - churnedCustomers;
    const churnRate = totalCustomers > 0 ? ((churnedCustomers / totalCustomers) * 100).toFixed(1) : 0;

    const avgSatisfaction = await collection.aggregate([
      { $group: { _id: null, avg: { $avg: '$SatisfactionScore' } } }
    ]).toArray();

    const avgTenure = await collection.aggregate([
      { $group: { _id: null, avg: { $avg: '$Tenure' } } }
    ]).toArray();

    const avgCashback = await collection.aggregate([
      { $group: { _id: null, avg: { $avg: '$CashbackAmount' } } }
    ]).toArray();

    const complainants = await collection.countDocuments({ Complain: 1 });
    const complaintRate = totalCustomers > 0 ? ((complainants / totalCustomers) * 100).toFixed(1) : 0;

    const avgChurnProb = await collection.aggregate([
      { $group: { _id: null, avg: { $avg: '$ChurnProbability' } } }
    ]).toArray();

    res.json({
      totalCustomers,
      churnedCustomers,
      nonChurned,
      churnRate: parseFloat(churnRate),
      avgSatisfaction: avgSatisfaction[0]?.avg?.toFixed(1) || 0,
      avgTenure: avgTenure[0]?.avg?.toFixed(1) || 0,
      avgCashback: avgCashback[0]?.avg?.toFixed(1) || 0,
      complainants,
      complaintRate: parseFloat(complaintRate),
      avgChurnProbability: avgChurnProb[0]?.avg?.toFixed(3) || 0,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Churn by Category ──
app.get('/api/churn-by-category', async (req, res) => {
  try {
    const result = await collection.aggregate([
      {
        $group: {
          _id: '$PreferedOrderCat',
          total: { $sum: 1 },
          churned: { $sum: { $cond: [{ $eq: ['$PredictedChurn', 1] }, 1, 0] } },
        }
      },
      { $project: { category: '$_id', total: 1, churned: 1, churnRate: { $multiply: [{ $divide: ['$churned', '$total'] }, 100] } } },
      { $sort: { churnRate: -1 } }
    ]).toArray();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Churn by City Tier ──
app.get('/api/churn-by-city', async (req, res) => {
  try {
    const result = await collection.aggregate([
      {
        $group: {
          _id: '$CityTier',
          total: { $sum: 1 },
          churned: { $sum: { $cond: [{ $eq: ['$PredictedChurn', 1] }, 1, 0] } },
        }
      },
      { $project: { cityTier: '$_id', total: 1, churned: 1, churnRate: { $multiply: [{ $divide: ['$churned', '$total'] }, 100] } } },
      { $sort: { _id: 1 } }
    ]).toArray();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Churn by Payment Mode ──
app.get('/api/churn-by-payment', async (req, res) => {
  try {
    const result = await collection.aggregate([
      {
        $group: {
          _id: '$PreferredPaymentMode',
          total: { $sum: 1 },
          churned: { $sum: { $cond: [{ $eq: ['$PredictedChurn', 1] }, 1, 0] } },
        }
      },
      { $project: { paymentMode: '$_id', total: 1, churned: 1, churnRate: { $multiply: [{ $divide: ['$churned', '$total'] }, 100] } } },
      { $sort: { churnRate: -1 } }
    ]).toArray();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Churn by Gender ──
app.get('/api/churn-by-gender', async (req, res) => {
  try {
    const result = await collection.aggregate([
      {
        $group: {
          _id: '$Gender',
          total: { $sum: 1 },
          churned: { $sum: { $cond: [{ $eq: ['$PredictedChurn', 1] }, 1, 0] } },
        }
      },
      { $project: { gender: '$_id', total: 1, churned: 1, churnRate: { $multiply: [{ $divide: ['$churned', '$total'] }, 100] } } }
    ]).toArray();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Churn by Marital Status ──
app.get('/api/churn-by-marital', async (req, res) => {
  try {
    const result = await collection.aggregate([
      {
        $group: {
          _id: '$MaritalStatus',
          total: { $sum: 1 },
          churned: { $sum: { $cond: [{ $eq: ['$PredictedChurn', 1] }, 1, 0] } },
        }
      },
      { $project: { status: '$_id', total: 1, churned: 1, churnRate: { $multiply: [{ $divide: ['$churned', '$total'] }, 100] } } }
    ]).toArray();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Satisfaction Score Distribution ──
app.get('/api/satisfaction-distribution', async (req, res) => {
  try {
    const result = await collection.aggregate([
      {
        $group: {
          _id: '$SatisfactionScore',
          total: { $sum: 1 },
          churned: { $sum: { $cond: [{ $eq: ['$PredictedChurn', 1] }, 1, 0] } },
        }
      },
      { $project: { score: '$_id', total: 1, churned: 1, retained: { $subtract: ['$total', '$churned'] } } },
      { $sort: { score: 1 } }
    ]).toArray();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Tenure Distribution ──
app.get('/api/tenure-distribution', async (req, res) => {
  try {
    const result = await collection.aggregate([
      {
        $bucket: {
          groupBy: '$Tenure',
          boundaries: [0, 5, 10, 15, 20, 30, 50, 100],
          default: '100+',
          output: {
            total: { $sum: 1 },
            churned: { $sum: { $cond: [{ $eq: ['$PredictedChurn', 1] }, 1, 0] } },
          }
        }
      },
      { $project: { range: '$_id', total: 1, churned: 1, retained: { $subtract: ['$total', '$churned'] } } },
      { $sort: { range: 1 } }
    ]).toArray();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Churn Probability Distribution (histogram) ──
app.get('/api/probability-distribution', async (req, res) => {
  try {
    const result = await collection.aggregate([
      {
        $bucket: {
          groupBy: '$ChurnProbability',
          boundaries: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.01],
          default: 'other',
          output: { count: { $sum: 1 } }
        }
      },
      { $project: { range: '$_id', count: 1 } }
    ]).toArray();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Customer Personas / Segments ──
app.get('/api/personas', async (req, res) => {
  try {
    const result = await collection.aggregate([
      {
        $addFields: {
          persona: {
            $switch: {
              branches: [
                {
                  case: {
                    $and: [
                      { $eq: ['$PredictedChurn', 1] },
                      { $eq: ['$Complain', 1] },
                      { $lte: ['$SatisfactionScore', 2] }
                    ]
                  },
                  then: 'Unhappy Churner'
                },
                {
                  case: {
                    $and: [
                      { $eq: ['$PredictedChurn', 1] },
                      { $gte: ['$ChurnProbability', 0.7] }
                    ]
                  },
                  then: 'High-Risk Churner'
                },
                {
                  case: {
                    $and: [
                      { $eq: ['$PredictedChurn', 1] },
                      { $lt: ['$ChurnProbability', 0.7] }
                    ]
                  },
                  then: 'Moderate-Risk'
                },
                {
                  case: {
                    $and: [
                      { $eq: ['$PredictedChurn', 0] },
                      { $gte: ['$SatisfactionScore', 4] },
                      { $gte: ['$Tenure', 10] }
                    ]
                  },
                  then: 'Loyal Champion'
                },
                {
                  case: {
                    $and: [
                      { $eq: ['$PredictedChurn', 0] },
                      { $gte: ['$CouponUsed', 3] }
                    ]
                  },
                  then: 'Deal Seeker'
                },
                {
                  case: {
                    $and: [
                      { $eq: ['$PredictedChurn', 0] },
                      { $lte: ['$Tenure', 5] }
                    ]
                  },
                  then: 'New Customer'
                },
              ],
              default: 'Steady Customer'
            }
          }
        }
      },
      {
        $group: {
          _id: '$persona',
          count: { $sum: 1 },
          avgSatisfaction: { $avg: '$SatisfactionScore' },
          avgTenure: { $avg: '$Tenure' },
          avgCashback: { $avg: '$CashbackAmount' },
          avgChurnProb: { $avg: '$ChurnProbability' },
          avgOrders: { $avg: '$OrderCount' },
          avgCoupons: { $avg: '$CouponUsed' },
          complaintRate: { $avg: { $cond: [{ $eq: ['$Complain', 1] }, 1, 0] } }
        }
      },
      { $sort: { avgChurnProb: -1 } }
    ]).toArray();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Login Device Breakdown ──
app.get('/api/login-devices', async (req, res) => {
  try {
    const result = await collection.aggregate([
      {
        $group: {
          _id: '$PreferredLoginDevice',
          total: { $sum: 1 },
          churned: { $sum: { $cond: [{ $eq: ['$PredictedChurn', 1] }, 1, 0] } },
        }
      },
      { $project: { device: '$_id', total: 1, churned: 1, churnRate: { $multiply: [{ $divide: ['$churned', '$total'] }, 100] } } }
    ]).toArray();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── At-Risk Customers (paginated) ──
app.get('/api/at-risk-customers', async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const skip = (page - 1) * limit;

    const totalAtRisk = await collection.countDocuments({ PredictedChurn: 1 });
    const customers = await collection
      .find({ PredictedChurn: 1 })
      .project({
        CustomerID: 1, Gender: 1, CityTier: 1, Tenure: 1,
        PreferedOrderCat: 1, SatisfactionScore: 1, Complain: 1,
        ChurnProbability: 1, PreferredPaymentMode: 1, MaritalStatus: 1,
        CashbackAmount: 1, OrderCount: 1, CouponUsed: 1,
        DaySinceLastOrder: 1, WarehouseToHome: 1, PreferredLoginDevice: 1,
      })
      .sort({ ChurnProbability: -1 })
      .skip(skip)
      .limit(limit)
      .toArray();

    res.json({ customers, total: totalAtRisk, page, limit, totalPages: Math.ceil(totalAtRisk / limit) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── All Customers (paginated + search) ──
app.get('/api/customers', async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const skip = (page - 1) * limit;
    const search = req.query.search || '';
    const churnFilter = req.query.churn; // '1', '0', or undefined

    let filter = {};
    if (search) {
      const numSearch = parseInt(search);
      if (!isNaN(numSearch)) {
        filter.CustomerID = numSearch;
      }
    }
    if (churnFilter !== undefined && churnFilter !== '') {
      filter.PredictedChurn = parseInt(churnFilter);
    }

    const totalCustomers = await collection.countDocuments(filter);
    const customers = await collection
      .find(filter)
      .sort({ ChurnProbability: -1 })
      .skip(skip)
      .limit(limit)
      .toArray();

    res.json({ customers, total: totalCustomers, page, limit, totalPages: Math.ceil(totalCustomers / limit) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Single Customer Detail ──
app.get('/api/customers/:id', async (req, res) => {
  try {
    const customerId = parseInt(req.params.id);
    const customer = await collection.findOne({ CustomerID: customerId });
    if (!customer) return res.status(404).json({ error: 'Customer not found' });
    res.json(customer);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Complaint vs Non-Complaint Churn ──
app.get('/api/complaint-impact', async (req, res) => {
  try {
    const result = await collection.aggregate([
      {
        $group: {
          _id: '$Complain',
          total: { $sum: 1 },
          churned: { $sum: { $cond: [{ $eq: ['$PredictedChurn', 1] }, 1, 0] } }
        }
      },
      {
        $project: {
          complained: { $cond: [{ $eq: ['$_id', 1] }, 'Complained', 'No Complaint'] },
          total: 1,
          churned: 1,
          churnRate: { $multiply: [{ $divide: ['$churned', '$total'] }, 100] }
        }
      }
    ]).toArray();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Cashback vs Churn scatter data ──
app.get('/api/cashback-churn', async (req, res) => {
  try {
    const result = await collection.aggregate([
      {
        $bucket: {
          groupBy: '$CashbackAmount',
          boundaries: [0, 50, 100, 150, 200, 250, 300, 400],
          default: '400+',
          output: {
            total: { $sum: 1 },
            churned: { $sum: { $cond: [{ $eq: ['$PredictedChurn', 1] }, 1, 0] } },
            avgCashback: { $avg: '$CashbackAmount' },
          }
        }
      },
      {
        $project: {
          range: '$_id',
          total: 1,
          churned: 1,
          retained: { $subtract: ['$total', '$churned'] },
          avgCashback: 1,
          churnRate: { $multiply: [{ $divide: ['$churned', '$total'] }, 100] }
        }
      },
      { $sort: { range: 1 } }
    ]).toArray();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Order Hike vs Churn ──
app.get('/api/order-hike-churn', async (req, res) => {
  try {
    const result = await collection.aggregate([
      {
        $bucket: {
          groupBy: '$OrderAmountHikeFromlastYear',
          boundaries: [0, 12, 14, 16, 18, 20, 22, 25, 30],
          default: '30+',
          output: {
            total: { $sum: 1 },
            churned: { $sum: { $cond: [{ $eq: ['$PredictedChurn', 1] }, 1, 0] } },
          }
        }
      },
      { $project: { range: '$_id', total: 1, churned: 1, churnRate: { $multiply: [{ $divide: ['$churned', '$total'] }, 100] } } },
      { $sort: { range: 1 } }
    ]).toArray();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

connectDB().then(() => {
  app.listen(PORT, () => {
    console.log(`API server running on http://localhost:${PORT}`);
  });
}).catch(err => {
  console.error('Failed to connect to MongoDB:', err);
  process.exit(1);
});
