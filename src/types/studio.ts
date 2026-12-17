export type Platform = 'shopee' | 'tiktok';

export type ReviewTone =
  | 'review_chan_that'
  | 'san_sale_nhanh'
  | 'unboxing_sang_trong'
  | 'so_sanh_chuyen_sau';

export type ScriptFramework = 'PAS' | 'AIDA' | 'HOOK_STORY_OFFER';

export type VoiceOption = 'Kore' | 'Puck' | 'Zephyr' | 'Fenrir';

export type MusicTrack = 'none' | 'lofi_chill' | 'upbeat_shop' | 'minimal_tech';

export type MotionPreset =
  | 'zoom_in'
  | 'zoom_out'
  | 'pan_left'
  | 'pan_right'
  | 'spotlight';

export type ProductCategory = 'tech' | 'beauty' | 'home' | 'fashion';

export type StudioView = 'studio' | 'script' | 'batch' | 'templates' | 'history';

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface HookVariant {
  id: string;
  styleLabel: string;
  headline: string;
  narration: string;
}

export interface AffiliateSeoPack {
  caption: string;
  hashtags: string[];
  pinnedComment: string;
  targetAudience: string;
  keySellingAngle: string;
  affiliateSubId?: string;
}

export interface ProductProfile {
  name: string;
  brand: string;
  platform: Platform;
  sourceUrl: string;
  affiliateUrl?: string;
  category: ProductCategory;
  priceText: string;
  originalPriceText?: string;
  commissionRateText?: string;
  ratingText: string;
  soldText: string;
  highlights: string[];
  ctaText: string;
  imageUrls: string[];
  groundingSources?: GroundingSource[];
}

export interface SceneItem {
  id: string;
  label: string;
  headline: string;
  narration: string;
  callout: string;
  durationSec: number;
  motion: MotionPreset;
  imageUrl: string;
}

export type PresenterLayout = 'split_host' | 'pip_corner' | 'full_host' | 'product_only';

export interface PresenterProfile {
  id: string;
  name: string;
  roleLabel: string;
  imageUrl: string;
  promptDescription: string;
  recommendedVoice: VoiceOption;
}

export interface PresenterConfig {
  characterId: string;
  name: string;
  roleLabel: string;
  imageUrl: string;
  promptDescription: string;
  layout: PresenterLayout;
}

export interface OmniVideoState {
  status: 'idle' | 'generating' | 'completed' | 'error';
  interactionId?: string;
  videoUrl?: string;
  mimeType?: string;
  durationSec: number;
  totalGeneratedSec: number;
  resolution: '360p' | '720p' | '1080p';
  prompt: string;
  useReferenceImage: boolean;
  includePresenterImage?: boolean;
  error?: string;
}

export interface VideoProject {
  id: string;
  product: ProductProfile;
  targetDurationSec: number;
  tone: ReviewTone;
  framework?: ScriptFramework;
  voice: VoiceOption;
  music: MusicTrack;
  showSubtitles: boolean;
  showPriceOverlay: boolean;
  presenter?: PresenterConfig;
  scenes: SceneItem[];
  hookVariants?: HookVariant[];
  activeHookId?: string;
  affiliateSeo?: AffiliateSeoPack;
  voiceoverUrl?: string;
  voiceoverStatus: 'idle' | 'generating' | 'ready' | 'error';
  voiceoverError?: string;
  omniVideo?: OmniVideoState;
  createdAt: string;
}

export interface BatchQueueItem {
  id: string;
  url: string;
  status: 'pending' | 'processing' | 'done' | 'error';
  error?: string;
  project?: VideoProject;
}

export interface ExportedVideo {
  id: string;
  projectTitle: string;
  platform: Platform;
  durationSec: number;
  resolution: string;
  fileSizeBytes: number;
  mimeType: string;
  fileExtension: string;
  blobUrl: string;
  thumbnailUrl: string;
  createdAt: string;
}
