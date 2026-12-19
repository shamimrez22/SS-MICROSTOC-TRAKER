export type AssetType = 'image' | 'vector' | 'illustration';

export type MarketplaceName =
  | 'Adobe Stock'
  | 'Shutterstock'
  | 'Freepik'
  | 'Vecteezy'
  | 'iStock'
  | 'Alamy'
  | 'Creative Fabrica'
  | 'Envato';

export type ResearchConfidence = 'High' | 'Medium' | 'Low' | 'Insufficient Data';

export type EvidenceType =
  | 'Public Calendar Baseline'
  | 'Public Trend Signal'
  | 'AI Research Suggestion'
  | 'User Sales Data'
  | 'User Uploaded Research'
  | 'Demo Seed';

export type EventCategory =
  | 'National & Cultural'
  | 'Seasonal'
  | 'Religious'
  | 'Shopping & Commercial'
  | 'Awareness'
  | 'Sports (Objects Only)'
  | 'Food & Beverage'
  | 'Business & Technology'
  | 'Education'
  | 'Environmental'
  | 'Travel & Architecture'
  | 'Creative & Lifestyle'
  | 'Niche & Unusual';

export type EventStatus =
  | 'START TODAY'
  | 'START IMMEDIATELY'
  | 'CRITICAL'
  | 'HIGH OPPORTUNITY'
  | 'MEDIUM OPPORTUNITY'
  | 'LOW OPPORTUNITY'
  | 'UPCOMING'
  | 'FUTURE OPPORTUNITY'
  | 'IN PRODUCTION'
  | 'COMPLETED'
  | 'MISSED'
  | 'RESEARCH REQUIRED';

export type ProductionStatus =
  | 'Planned'
  | 'Not Started'
  | 'In Progress'
  | 'Completed'
  | 'Ready for Upload'
  | 'Uploaded'
  | 'Accepted'
  | 'Rejected'
  | 'Sold';

export type DailyTaskStatus =
  | 'Not Started'
  | 'In Progress'
  | 'Completed'
  | 'Skipped'
  | 'Saved for Later';

export type PreviewLabel =
  | 'AI-Generated Concept'
  | 'Vector Concept Artwork'
  | 'Editorial Concept Artwork'
  | 'Reference Concept'
  | 'User-Uploaded Sample';

export type NavSectionId =
  | 'dashboard'
  | 'daily-planner'
  | 'calendar'
  | 'event-discovery'
  | 'market-intel'
  | 'image-market'
  | 'vector-market'
  | 'illustration-market'
  | 'keywords'
  | 'trending'
  | 'countries'
  | 'idea-generator'
  | 'collections'
  | 'production'
  | 'seo-generator'
  | 'sales'
  | 'reports'
  | 'notifications'
  | 'sources'
  | 'api-settings'
  | 'adobe-tracker'
  | 'settings';

export interface OpportunityScoreBreakdown {
  demandEvidence: number;
  buyerIntent: number;
  competitionSafety: number; // higher = lower estimated saturation
  seasonalTiming: number;
  countryRelevance: number;
  differentiation: number;
  marketplaceFit: number;
  personalSalesRelevance: number;
  overall: number;
  confidence: ResearchConfidence;
  reason: string;
}

export interface DesignOpportunity {
  id: string;
  title: string;
  assetType: AssetType;
  category: string;
  visualStyle: string;
  eventId?: string;
  eventName: string;
  countryRelevance: string[];
  description: string;
  composition: string;
  colorPalette: string[];
  backgroundType: string;
  buyerUseCase: string;
  formats: string[];
  keywords: string[];
  longTailKeywords: string[];
  demandIndicator: 'Strong Signal' | 'Moderate Signal' | 'Emerging Signal' | 'Limited Evidence';
  competitionIndicator: 'Lower Saturation' | 'Moderate' | 'High Competition' | 'Unverified';
  opportunityScore: number;
  scoreBreakdown: OpportunityScoreBreakdown;
  targetMarketplaces: MarketplaceName[];
  researchSource: string;
  sourceUrl?: string;
  evidenceType: EvidenceType;
  researchDate: string;
  confidence: ResearchConfidence;
  previewImageUrl?: string;
  previewVariant: string; // key for custom SVG/CSS procedural preview if no raster asset
  previewLabel: PreviewLabel;
  saved?: boolean;
  isUserCreated?: boolean;
}

export interface MicrostockEvent {
  id: string;
  name: string;
  description: string;
  date: string; // YYYY-MM-DD
  isMovable?: boolean;
  countries: string[];
  region: string;
  category: EventCategory;
  leadTimeDays: number; // default 45
  commercialRelevance: number; // 0-100
  buyerIntent: number; // 0-100
  competitionSafety: number; // 0-100
  designDifferentiation: number; // 0-100
  opportunityScore: number;
  confidence: ResearchConfidence;
  demandEvidence: string;
  competitionNote: string;
  recommendationReason: string;
  marketplaces: MarketplaceName[];
  sourceName: string;
  sourceUrl: string;
  verificationStatus: 'Verified Official Calendar' | 'Estimated Movable Date' | 'AI Suggestion — Verify Date' | 'User Custom';
  lastChecked: string;
  nextReviewDate: string;
  imageKeywords: string[];
  vectorKeywords: string[];
  illustrationKeywords: string[];
  imageConcepts: string[];
  vectorConcepts: string[];
  illustrationConcepts: string[];
  saved?: boolean;
  ignored?: boolean;
  isDiscovered?: boolean;
  productionProgress?: number; // 0-100
  manualStatus?: EventStatus;
  notes?: string;
}

export interface DailyTask {
  id: string;
  date: string; // YYYY-MM-DD
  assetType: AssetType;
  eventId?: string;
  eventName: string;
  designId?: string;
  title: string;
  reason: string;
  suggestedQuantity: number;
  keywords: string[];
  marketplace: MarketplaceName;
  opportunityScore: number;
  confidence: ResearchConfidence;
  priority: 'Critical' | 'High' | 'Medium' | 'Low';
  startDate: string;
  completionDeadline: string;
  status: DailyTaskStatus;
  previewImageUrl?: string;
  previewVariant?: string;
  createdAt?: string;
}

export interface DesignCollection {
  id: string;
  name: string;
  eventId?: string;
  eventName: string;
  description: string;
  plannedImageCount: number;
  completedImageCount: number;
  plannedVectorCount: number;
  completedVectorCount: number;
  plannedIllustrationCount: number;
  completedIllustrationCount: number;
  keywords: string[];
  targetMarketplaces: MarketplaceName[];
  uploadStatus: 'Planning' | 'In Progress' | 'Ready to Upload' | 'Uploaded';
  updatedAt: string;
}

export interface ProductionRecord {
  id: string;
  title: string;
  eventId?: string;
  eventName: string;
  country: string;
  assetType: AssetType;
  category: string;
  concept: string;
  marketplace: MarketplaceName;
  creationDate: string;
  completionDate?: string;
  uploadDate?: string;
  status: ProductionStatus;
  notes?: string;
  revenue?: number;
  downloads?: number;
}

export interface KeywordRecord {
  id: string;
  phrase: string;
  assetType: AssetType;
  group:
    | 'Primary'
    | 'Long-Tail'
    | 'Commercial Buyer'
    | 'Seasonal'
    | 'Style'
    | 'Background'
    | 'Photography'
    | 'Vector'
    | 'Illustration'
    | 'Niche'
    | 'Related Search'
    | 'Design-Specific';
  eventName: string;
  searchIntent: 'Commercial' | 'Transactional' | 'Informational' | 'Editorial';
  relevanceScore: number;
  demandIndicator: 'Strong Signal' | 'Moderate Signal' | 'Emerging' | 'AI Suggestion';
  competitionIndicator: 'Lower Saturation' | 'Moderate' | 'High' | 'Unverified';
  marketplace: MarketplaceName | 'All';
  source: string;
  evidenceType: EvidenceType;
  researchDate: string;
  saved?: boolean;
}

export interface SavedKeywordCollection {
  id: string;
  name: string;
  assetType: AssetType;
  eventName: string;
  marketplace: MarketplaceName | 'All';
  keywords: string[];
  createdAt: string;
}

export interface SEORecord {
  id: string;
  marketplace: MarketplaceName;
  assetType: AssetType;
  concept: string;
  language: string;
  title: string;
  description: string;
  keywords: string[];
  longTailKeywords: string[];
  relatedPhrases: string[];
  complianceNote: string;
  createdAt: string;
}

export interface SalesRecord {
  id: string;
  date: string; // YYYY-MM-DD
  marketplace: MarketplaceName;
  assetType: AssetType;
  title: string;
  category: string;
  eventName?: string;
  keywords: string[];
  downloads: number;
  revenue: number;
  status: 'Sold' | 'Rejected' | 'Pending';
  isDemoSample?: boolean;
}

export interface ResearchSource {
  id: string;
  name: string;
  category: 'Official Calendar' | 'Public Trends' | 'Marketplace Guidelines' | 'User Upload' | 'Authorized API';
  url: string;
  verificationStatus: 'Active Reference' | 'Requires Manual Check' | 'Live API Unavailable' | 'User Provided';
  evidenceType: EvidenceType;
  lastChecked: string;
  nextReviewDate: string;
  confidence: ResearchConfidence;
  notes: string;
}

export interface SavedMarketResearch {
  id: string;
  topic: string;
  assetType: AssetType;
  country: string;
  summary: string;
  buyerUseCases: string[];
  trendIndicators: string[];
  searchPhrases: string[];
  demandEvidence: string;
  competitionIndicators: string;
  underservedAngles: string[];
  differentiationIdeas: string[];
  recommendedMarketplaces: MarketplaceName[];
  evidenceType: EvidenceType;
  confidence: ResearchConfidence;
  sourceName: string;
  sourceUrl?: string;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  type:
    | '45-day-window'
    | 'event-opportunity'
    | 'niche-event'
    | 'deadline'
    | 'unfinished-task'
    | 'research'
    | 'sales'
    | 'api-error'
    | 'source-unavailable';
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
  targetSection?: NavSectionId;
  severity: 'info' | 'warning' | 'critical' | 'success';
}

export interface ContentAuditEntry {
  id: string;
  timestamp: string;
  module: string;
  rejectedText: string;
  violationType: 'human' | 'animal' | 'idol';
  matchedTerms: string[];
  actionTaken: string;
}

export interface UserPreferences {
  defaultLeadTimeDays: number;
  defaultCountries: string[];
  timezone: string;
  selectedGeminiModel: 'gemini-helium' | 'gemini-3.5-flash-lite';
  dailyCapacity: {
    image: number;
    vector: number;
    illustration: number;
  };
  notifications: {
    fortyFiveDayWindow: boolean;
    deadlines: boolean;
    unfinishedTasks: boolean;
    researchUpdates: boolean;
    apiErrors: boolean;
  };
  researchFrequency: 'Manual' | 'Daily' | 'Weekly';
}

export interface GlobalSearchResult {
  id: string;
  type: 'Event' | 'Image' | 'Vector' | 'Illustration' | 'Keyword' | 'Task' | 'Production' | 'Sale';
  title: string;
  subtitle: string;
  section: NavSectionId;
}
