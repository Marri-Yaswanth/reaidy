# Inventory Forecast Dashboard

An AI-powered inventory forecasting dashboard that analyzes sales history and predicts future inventory requirements using OpenAI/Claude API.

![Dashboard Preview](docs/dashboard-preview.png)

## Features

- 📊 **Sales Data Management**: Upload CSV files or manually enter sales records
- 🤖 **AI-Powered Forecasting**: Uses OpenAI/Claude to analyze trends and predict inventory needs
- 📈 **Interactive Charts**: Visualize sales trends, forecasts, and inventory levels
- 🚨 **Reorder Alerts**: Automatic notifications when stock falls below threshold
- 📍 **Regional Analysis**: Break down forecasts by product and region
- 📄 **PDF Export**: Generate professional forecast reports
- 🔄 **Real-time Updates**: Live dashboard with automatic data refresh

## Tech Stack

### Frontend
- React.js 18
- Chart.js / React-Chartjs-2
- Tailwind CSS
- Axios
- jsPDF

### Backend
- Node.js
- Express.js
- MongoDB with Mongoose
- OpenAI / Anthropic Claude API

## Prerequisites

- Node.js 18+
- MongoDB Atlas account (or local MongoDB)
- OpenAI API key or Anthropic Claude API key

## Installation

1. **Clone the repository**
```bash
git clone https://github.com/yourusername/inventory-forecast-dashboard.git
cd inventory-forecast-dashboard
```

2. **Install dependencies**
```bash
npm run install:all
```

3. **Configure environment variables**

Create `.env` file in the `server` directory:
```env
PORT=5000
MONGODB_URI=mongodb+srv://your-connection-string
OPENAI_API_KEY=your-openai-api-key
# Or use Claude
ANTHROPIC_API_KEY=your-anthropic-api-key
AI_PROVIDER=openai  # or 'anthropic'
JWT_SECRET=your-jwt-secret
```

4. **Seed sample data (optional)**
```bash
cd server
npm run seed
```

5. **Start the application**
```bash
# From root directory
npm run dev
```

The application will be available at:
- Frontend: http://localhost:3000
- Backend API: http://localhost:5000

## API Endpoints

### Products
- `GET /api/products` - Get all products
- `POST /api/products` - Create a product
- `PUT /api/products/:id` - Update a product
- `DELETE /api/products/:id` - Delete a product

### Sales
- `GET /api/sales` - Get sales records with filters
- `POST /api/sales` - Create a sale record
- `POST /api/sales/upload` - Upload CSV sales data
- `GET /api/sales/summary` - Get sales summary by product/region

### Forecasts
- `POST /api/forecasts/generate` - Generate AI forecast
- `GET /api/forecasts` - Get all forecasts
- `GET /api/forecasts/:id` - Get specific forecast
- `GET /api/forecasts/alerts` - Get reorder alerts

### Reports
- `POST /api/reports/pdf` - Generate PDF report

## Sample Data Format

### Sales CSV Format
```csv
date,product_id,product_name,quantity,unit_price,region,category
2025-01-01,PROD001,Widget A,150,29.99,North,Electronics
2025-01-01,PROD002,Gadget B,85,49.99,South,Electronics
```

## Project Structure

```
inventory-forecast-dashboard/
├── client/                 # React frontend
│   ├── public/
│   ├── src/
│   │   ├── components/    # Reusable components
│   │   ├── pages/         # Page components
│   │   ├── services/      # API services
│   │   ├── hooks/         # Custom hooks
│   │   └── utils/         # Utility functions
│   └── package.json
├── server/                 # Node.js backend
│   ├── controllers/       # Route controllers
│   ├── models/           # Mongoose models
│   ├── routes/           # Express routes
│   ├── services/         # Business logic
│   ├── middleware/       # Custom middleware
│   └── package.json
├── data/                  # Sample datasets
└── docs/                  # Documentation
```

## Forecast Algorithm

The forecasting system uses a combination of:
1. **Statistical Analysis**: Moving averages, trend detection
2. **AI Analysis**: OpenAI/Claude analyzes patterns and external factors
3. **Seasonal Adjustment**: Accounts for seasonal variations
4. **Safety Stock Calculation**: Includes buffer for demand variability

## Screenshots

### Dashboard Overview
![Dashboard](docs/screenshots/dashboard.png)

### Forecast Charts
![Forecasts](docs/screenshots/forecasts.png)

### Reorder Alerts
![Alerts](docs/screenshots/alerts.png)

## Contributing

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## Acknowledgments

- OpenAI for GPT API
- Anthropic for Claude API
- Chart.js team for visualization library
