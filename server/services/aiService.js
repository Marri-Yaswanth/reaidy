const OpenAI = require('openai');
const Anthropic = require('anthropic');

class AIService {
  constructor() {
    this.provider = process.env.AI_PROVIDER || 'openai';
    
    if (this.provider === 'openai') {
      this.client = new OpenAI({
        apiKey: process.env.OPENAI_API_KEY
      });
    } else {
      this.client = new Anthropic({
        apiKey: process.env.ANTHROPIC_API_KEY
      });
    }
  }

  async analyzeSalesTrends(salesData, productInfo, options = {}) {
    const { forecastDays = 30, includeSeasonality = true } = options;

    const prompt = this.buildAnalysisPrompt(salesData, productInfo, forecastDays, includeSeasonality);

    try {
      let response;
      
      if (this.provider === 'openai') {
        response = await this.callOpenAI(prompt);
      } else {
        response = await this.callAnthropic(prompt);
      }

      return this.parseAIResponse(response);
    } catch (error) {
      console.error('AI Analysis Error:', error);
      throw new Error(`AI analysis failed: ${error.message}`);
    }
  }

  buildAnalysisPrompt(salesData, productInfo, forecastDays, includeSeasonality) {
    const salesSummary = this.summarizeSalesData(salesData);
    
    return `You are an expert inventory analyst and demand forecasting specialist. Analyze the following sales data and provide detailed inventory forecasts.

PRODUCT INFORMATION:
- Product ID: ${productInfo.productId}
- Product Name: ${productInfo.name}
- Category: ${productInfo.category}
- Current Stock: ${productInfo.currentStock} units
- Reorder Threshold: ${productInfo.reorderThreshold} units
- Safety Stock: ${productInfo.safetyStock} units
- Lead Time: ${productInfo.leadTimeDays} days

HISTORICAL SALES DATA SUMMARY:
${salesSummary}

RAW SALES DATA (last 90 days by date):
${JSON.stringify(salesData.slice(-90), null, 2)}

ANALYSIS REQUIREMENTS:
1. Analyze sales trends and patterns
2. Identify any seasonality or cyclical patterns
3. Detect anomalies or unusual patterns
4. Forecast demand for the next ${forecastDays} days
5. Provide confidence intervals for predictions
6. Recommend reorder timing and quantities

Please respond with a JSON object in the following exact format:
{
  "analysis": {
    "trendDirection": "increasing|decreasing|stable",
    "trendStrength": 0.0-1.0,
    "seasonalityDetected": true|false,
    "seasonalPattern": "description if detected",
    "anomaliesFound": ["list of anomalies"],
    "confidenceScore": 0.0-1.0
  },
  "predictions": [
    {
      "date": "YYYY-MM-DD",
      "predictedDemand": number,
      "confidenceLow": number,
      "confidenceHigh": number
    }
  ],
  "insights": "Detailed narrative analysis of the sales patterns and factors affecting demand",
  "factors": ["List of key factors influencing the forecast"],
  "recommendations": ["Actionable recommendations for inventory management"],
  "reorderSuggestion": {
    "shouldReorder": true|false,
    "urgency": "critical|high|medium|low",
    "suggestedQuantity": number,
    "optimalReorderDate": "YYYY-MM-DD",
    "reasoning": "Explanation for the recommendation"
  }
}

Ensure all dates are in ISO format (YYYY-MM-DD) and all numbers are realistic based on the historical data.`;
  }

  summarizeSalesData(salesData) {
    if (!salesData || salesData.length === 0) {
      return 'No historical sales data available.';
    }

    const totalSales = salesData.reduce((sum, d) => sum + d.quantity, 0);
    const avgDaily = totalSales / salesData.length;
    const maxSale = Math.max(...salesData.map(d => d.quantity));
    const minSale = Math.min(...salesData.map(d => d.quantity));
    
    // Calculate trend
    const recentSales = salesData.slice(-30);
    const olderSales = salesData.slice(-60, -30);
    const recentAvg = recentSales.reduce((sum, d) => sum + d.quantity, 0) / (recentSales.length || 1);
    const olderAvg = olderSales.reduce((sum, d) => sum + d.quantity, 0) / (olderSales.length || 1);
    const trendPercent = olderAvg > 0 ? ((recentAvg - olderAvg) / olderAvg * 100).toFixed(1) : 0;

    // Group by region
    const byRegion = {};
    salesData.forEach(d => {
      if (!byRegion[d.region]) byRegion[d.region] = 0;
      byRegion[d.region] += d.quantity;
    });

    return `
- Total Period: ${salesData.length} days of data
- Total Units Sold: ${totalSales}
- Average Daily Sales: ${avgDaily.toFixed(1)} units
- Max Daily Sales: ${maxSale} units
- Min Daily Sales: ${minSale} units
- Recent Trend: ${trendPercent}% change (last 30 days vs previous 30 days)
- Sales by Region: ${Object.entries(byRegion).map(([r, q]) => `${r}: ${q} units`).join(', ')}
    `;
  }

  async callOpenAI(prompt) {
    const completion = await this.client.chat.completions.create({
      model: 'gpt-4-turbo-preview',
      messages: [
        {
          role: 'system',
          content: 'You are an expert inventory and demand forecasting analyst. Always respond with valid JSON.'
        },
        {
          role: 'user',
          content: prompt
        }
      ],
      temperature: 0.3,
      max_tokens: 4000,
      response_format: { type: 'json_object' }
    });

    return completion.choices[0].message.content;
  }

  async callAnthropic(prompt) {
    const message = await this.client.messages.create({
      model: 'claude-3-5-sonnet-20241022',
      max_tokens: 4000,
      messages: [
        {
          role: 'user',
          content: `${prompt}\n\nIMPORTANT: Respond ONLY with the JSON object, no additional text or markdown formatting.`
        }
      ]
    });

    return message.content[0].text;
  }

  parseAIResponse(response) {
    try {
      // Clean response - remove markdown code blocks if present
      let cleanResponse = response.trim();
      if (cleanResponse.startsWith('```json')) {
        cleanResponse = cleanResponse.slice(7);
      }
      if (cleanResponse.startsWith('```')) {
        cleanResponse = cleanResponse.slice(3);
      }
      if (cleanResponse.endsWith('```')) {
        cleanResponse = cleanResponse.slice(0, -3);
      }

      const parsed = JSON.parse(cleanResponse.trim());
      
      // Validate required fields
      if (!parsed.predictions || !Array.isArray(parsed.predictions)) {
        throw new Error('Missing predictions array');
      }

      // Ensure dates are properly formatted
      parsed.predictions = parsed.predictions.map(p => ({
        date: new Date(p.date),
        predictedDemand: Math.round(p.predictedDemand),
        confidenceLow: Math.round(p.confidenceLow),
        confidenceHigh: Math.round(p.confidenceHigh)
      }));

      return parsed;
    } catch (error) {
      console.error('Failed to parse AI response:', error);
      console.error('Raw response:', response);
      throw new Error('Failed to parse AI analysis response');
    }
  }

  // Fallback statistical forecasting when AI is unavailable
  generateStatisticalForecast(salesData, forecastDays = 30) {
    if (!salesData || salesData.length === 0) {
      return this.generateDefaultForecast(forecastDays);
    }

    // Calculate moving average
    const windowSize = Math.min(7, salesData.length);
    const recentData = salesData.slice(-windowSize);
    const avgDemand = recentData.reduce((sum, d) => sum + d.quantity, 0) / windowSize;

    // Calculate standard deviation for confidence intervals
    const variance = recentData.reduce((sum, d) => sum + Math.pow(d.quantity - avgDemand, 2), 0) / windowSize;
    const stdDev = Math.sqrt(variance);

    // Simple trend detection
    const halfPoint = Math.floor(recentData.length / 2);
    const firstHalfAvg = recentData.slice(0, halfPoint).reduce((sum, d) => sum + d.quantity, 0) / halfPoint;
    const secondHalfAvg = recentData.slice(halfPoint).reduce((sum, d) => sum + d.quantity, 0) / (recentData.length - halfPoint);
    const trendFactor = secondHalfAvg / firstHalfAvg;

    const predictions = [];
    let currentDemand = avgDemand;

    for (let i = 0; i < forecastDays; i++) {
      const date = new Date();
      date.setDate(date.getDate() + i + 1);

      // Apply trend
      currentDemand *= Math.pow(trendFactor, 1 / windowSize);

      predictions.push({
        date,
        predictedDemand: Math.round(currentDemand),
        confidenceLow: Math.round(Math.max(0, currentDemand - 1.96 * stdDev)),
        confidenceHigh: Math.round(currentDemand + 1.96 * stdDev)
      });
    }

    return {
      analysis: {
        trendDirection: trendFactor > 1.05 ? 'increasing' : trendFactor < 0.95 ? 'decreasing' : 'stable',
        trendStrength: Math.abs(trendFactor - 1),
        seasonalityDetected: false,
        confidenceScore: 0.6
      },
      predictions,
      insights: 'Statistical forecast based on moving average and trend analysis.',
      factors: ['Historical sales average', 'Recent trend direction'],
      recommendations: ['Review forecast with domain knowledge', 'Monitor actual sales vs forecast']
    };
  }

  generateDefaultForecast(forecastDays) {
    const predictions = [];
    const baselineDemand = 50; // Default baseline

    for (let i = 0; i < forecastDays; i++) {
      const date = new Date();
      date.setDate(date.getDate() + i + 1);

      predictions.push({
        date,
        predictedDemand: baselineDemand,
        confidenceLow: Math.round(baselineDemand * 0.7),
        confidenceHigh: Math.round(baselineDemand * 1.3)
      });
    }

    return {
      analysis: {
        trendDirection: 'stable',
        trendStrength: 0,
        seasonalityDetected: false,
        confidenceScore: 0.3
      },
      predictions,
      insights: 'Default forecast generated due to insufficient historical data.',
      factors: ['Insufficient historical data'],
      recommendations: ['Collect more sales data for accurate forecasting']
    };
  }
}

module.exports = new AIService();
