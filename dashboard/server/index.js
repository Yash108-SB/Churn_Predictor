/* eslint-disable no-undef */
import express from 'express';
import cors from 'cors';
import { MongoClient } from 'mongodb';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3001;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017';
const DB_NAME = process.env.DB_NAME || 'ecommerce';
const COLLECTION = process.env.COLLECTION || 'churn_predictions';
const NVIDIA_NIM_API_KEY = process.env.NVIDIA_NIM_API_KEY || '';
const NVIDIA_NIM_BASE_URL = process.env.NVIDIA_NIM_BASE_URL || 'https://integrate.api.nvidia.com/v1';
const NVIDIA_NIM_MODEL = process.env.NVIDIA_NIM_MODEL || 'meta/llama-3.1-70b-instruct';

app.use(cors());
app.use(express.json());

// Serve built React frontend in production
const distPath = path.join(__dirname, '..', 'dist');
app.use(express.static(distPath));

let db;
let collection;

async function connectDB() {
  const client = new MongoClient(MONGO_URI);
  await client.connect();
  db = client.db(DB_NAME);
  collection = db.collection(COLLECTION);
  console.log(`Connected to MongoDB: ${DB_NAME}.${COLLECTION}`);
}

// ── Gather live KPI + persona context for the chatbot ──
async function gatherBusinessContext() {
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

  const avgOrders = await collection.aggregate([
    { $group: { _id: null, avg: { $avg: '$OrderCount' } } }
  ]).toArray();

  const avgCoupons = await collection.aggregate([
    { $group: { _id: null, avg: { $avg: '$CouponUsed' } } }
  ]).toArray();

  // Persona breakdown
  const personas = await collection.aggregate([
    {
      $addFields: {
        persona: {
          $switch: {
            branches: [
              { case: { $and: [{ $eq: ['$PredictedChurn', 1] }, { $eq: ['$Complain', 1] }, { $lte: ['$SatisfactionScore', 2] }] }, then: 'Unhappy Churner' },
              { case: { $and: [{ $eq: ['$PredictedChurn', 1] }, { $gte: ['$ChurnProbability', 0.7] }] }, then: 'High-Risk Churner' },
              { case: { $and: [{ $eq: ['$PredictedChurn', 1] }, { $lt: ['$ChurnProbability', 0.7] }] }, then: 'Moderate-Risk' },
              { case: { $and: [{ $eq: ['$PredictedChurn', 0] }, { $gte: ['$SatisfactionScore', 4] }, { $gte: ['$Tenure', 10] }] }, then: 'Loyal Champion' },
              { case: { $and: [{ $eq: ['$PredictedChurn', 0] }, { $gte: ['$CouponUsed', 3] }] }, then: 'Deal Seeker' },
              { case: { $and: [{ $eq: ['$PredictedChurn', 0] }, { $lte: ['$Tenure', 5] }] }, then: 'New Customer' },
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

  // Churn by category
  const churnByCategory = await collection.aggregate([
    { $group: { _id: '$PreferedOrderCat', total: { $sum: 1 }, churned: { $sum: { $cond: [{ $eq: ['$PredictedChurn', 1] }, 1, 0] } } } },
    { $project: { category: '$_id', total: 1, churned: 1, churnRate: { $multiply: [{ $divide: ['$churned', '$total'] }, 100] } } },
    { $sort: { churnRate: -1 } }
  ]).toArray();

  // Churn by city tier
  const churnByCity = await collection.aggregate([
    { $group: { _id: '$CityTier', total: { $sum: 1 }, churned: { $sum: { $cond: [{ $eq: ['$PredictedChurn', 1] }, 1, 0] } } } },
    { $project: { cityTier: '$_id', total: 1, churned: 1, churnRate: { $multiply: [{ $divide: ['$churned', '$total'] }, 100] } } },
    { $sort: { _id: 1 } }
  ]).toArray();

  // Churn by payment mode
  const churnByPayment = await collection.aggregate([
    { $group: { _id: '$PreferredPaymentMode', total: { $sum: 1 }, churned: { $sum: { $cond: [{ $eq: ['$PredictedChurn', 1] }, 1, 0] } } } },
    { $project: { paymentMode: '$_id', total: 1, churned: 1, churnRate: { $multiply: [{ $divide: ['$churned', '$total'] }, 100] } } },
    { $sort: { churnRate: -1 } }
  ]).toArray();

  // Churn by gender
  const churnByGender = await collection.aggregate([
    { $group: { _id: '$Gender', total: { $sum: 1 }, churned: { $sum: { $cond: [{ $eq: ['$PredictedChurn', 1] }, 1, 0] } } } },
    { $project: { gender: '$_id', total: 1, churned: 1, churnRate: { $multiply: [{ $divide: ['$churned', '$total'] }, 100] } } }
  ]).toArray();

  const personaSummary = personas.map(p =>
    `  - ${p._id}: ${p.count} customers | Avg Satisfaction: ${p.avgSatisfaction?.toFixed(1)} | Avg Tenure: ${p.avgTenure?.toFixed(1)} months | Avg Churn Prob: ${(p.avgChurnProb * 100)?.toFixed(1)}% | Avg Orders: ${p.avgOrders?.toFixed(1)} | Avg Coupons: ${p.avgCoupons?.toFixed(1)} | Complaint Rate: ${(p.complaintRate * 100)?.toFixed(1)}%`
  ).join('\n');

  const categorySummary = churnByCategory.map(c =>
    `  - ${c.category}: ${c.churned}/${c.total} churned (${c.churnRate?.toFixed(1)}%)`
  ).join('\n');

  const citySummary = churnByCity.map(c =>
    `  - City Tier ${c.cityTier}: ${c.churned}/${c.total} churned (${c.churnRate?.toFixed(1)}%)`
  ).join('\n');

  const paymentSummary = churnByPayment.map(p =>
    `  - ${p.paymentMode}: ${p.churned}/${p.total} churned (${p.churnRate?.toFixed(1)}%)`
  ).join('\n');

  const genderSummary = churnByGender.map(g =>
    `  - ${g.gender}: ${g.churned}/${g.total} churned (${g.churnRate?.toFixed(1)}%)`
  ).join('\n');

  return `
LIVE E-COMMERCE BUSINESS KPIs (from MongoDB)

KEY METRICS:
  - Total Customers: ${totalCustomers}
  - Churned Customers (predicted): ${churnedCustomers}
  - Retained Customers: ${nonChurned}
  - Churn Rate: ${churnRate}%
  - Average Satisfaction Score: ${avgSatisfaction[0]?.avg?.toFixed(2) || 'N/A'} / 5
  - Average Tenure: ${avgTenure[0]?.avg?.toFixed(1) || 'N/A'} months
  - Average Cashback Amount: Rs.${avgCashback[0]?.avg?.toFixed(2) || 'N/A'}
  - Total Complainants: ${complainants} (${complaintRate}%)
  - Average Churn Probability: ${(avgChurnProb[0]?.avg * 100)?.toFixed(1) || 'N/A'}%
  - Average Orders per Customer: ${avgOrders[0]?.avg?.toFixed(1) || 'N/A'}
  - Average Coupons Used: ${avgCoupons[0]?.avg?.toFixed(1) || 'N/A'}

CUSTOMER PERSONAS:
${personaSummary}

CHURN BY PRODUCT CATEGORY:
${categorySummary}

CHURN BY CITY TIER:
${citySummary}

CHURN BY PAYMENT MODE:
${paymentSummary}

CHURN BY GENDER:
${genderSummary}
`.trim();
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

    const highRiskCount = await collection.countDocuments({ ChurnProbability: { $gte: 0.9 } });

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
      highRiskCount,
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
      { $project: {
        category: {
          $cond: {
            if: { $or: [{ $eq: ['$_id', null] }, { $eq: ['$_id', ''] }, { $eq: ['$_id', ' '] }] },
            then: 'Fashion',
            else: '$_id'
          }
        },
        total: 1, churned: 1, churnRate: { $multiply: [{ $divide: ['$churned', '$total'] }, 100] }
      }},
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

// ════════════════════════════════════════════════════════════════
// ── AI CHATBOT ENDPOINT (NVIDIA NIM) ──
// ════════════════════════════════════════════════════════════════
app.post('/api/chat', async (req, res) => {
  try {
    const { message, history = [] } = req.body;

    if (!message || typeof message !== 'string') {
      return res.status(400).json({ error: 'Message is required.' });
    }

    if (!NVIDIA_NIM_API_KEY) {
      return res.status(500).json({
        error: 'NVIDIA NIM API key not configured. Set NVIDIA_NIM_API_KEY in your .env file.'
      });
    }

    // Gather live business context
    const businessContext = await gatherBusinessContext();

    const systemPrompt = `You are "ChurnGuard AI", an intelligent business analytics assistant for an e-commerce company. You have access to LIVE business data and KPIs computed from our MongoDB database.

Your role is to answer questions from senior management and stakeholders about:
- Customer churn patterns and predictions
- Customer persona insights (Unhappy Churner, High-Risk Churner, Moderate-Risk, Loyal Champion, Deal Seeker, New Customer, Steady Customer)
- Business KPIs (churn rate, satisfaction scores, complaint rates, etc.)
- Actionable recommendations to reduce churn
- Revenue impact analysis
- Customer segment behavior

IMPORTANT RULES:
1. Always base your answers on the LIVE DATA provided below. Never make up numbers.
2. Be concise but insightful — management doesn't want fluff.
3. When giving recommendations, be specific and data-driven.
4. Use bullet points and structure your answers for quick scanning.
5. If asked something outside the data scope, say so honestly.
6. Always think from a business perspective — revenue, retention, growth.
7. Format numbers nicely (e.g., percentages with 1 decimal, currency with Rs.).

LIVE BUSINESS DATA:
${businessContext}`;

    // Build messages array for NIM API
    const messages = [
      { role: 'system', content: systemPrompt },
    ];

    // Add conversation history (last 10 exchanges max)
    const recentHistory = history.slice(-20);
    for (const msg of recentHistory) {
      messages.push({
        role: msg.role,
        content: msg.content,
      });
    }

    // Add current user message
    messages.push({ role: 'user', content: message });

    // Call NVIDIA NIM API
    const nimResponse = await fetch(`${NVIDIA_NIM_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${NVIDIA_NIM_API_KEY}`,
      },
      body: JSON.stringify({
        model: NVIDIA_NIM_MODEL,
        messages,
        temperature: 0.4,
        max_tokens: 1024,
        top_p: 0.9,
      }),
    });

    if (!nimResponse.ok) {
      const errorBody = await nimResponse.text();
      console.error('NVIDIA NIM API error:', nimResponse.status, errorBody);
      return res.status(502).json({
        error: `AI service error (${nimResponse.status}). Please check your API key and try again.`,
      });
    }

    const nimData = await nimResponse.json();
    const reply = nimData.choices?.[0]?.message?.content || 'Sorry, I could not generate a response.';

    res.json({
      reply,
      model: NVIDIA_NIM_MODEL,
      usage: nimData.usage || {},
    });
  } catch (err) {
    console.error('Chat endpoint error:', err);
    res.status(500).json({ error: err.message });
  }
});

// SPA fallback — serve index.html for any non-API GET request (Express 5 compatible)
app.use((req, res, next) => {
  if (req.method === 'GET' && !req.path.startsWith('/api')) {
    res.sendFile(path.join(distPath, 'index.html'));
  } else {
    next();
  }
});

connectDB().then(() => {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`API server running on http://0.0.0.0:${PORT}`);
  });
}).catch(err => {
  console.error('Failed to connect to MongoDB:', err);
  process.exit(1);
});
