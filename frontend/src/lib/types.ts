export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  plan: string;
  isEmailVerified: boolean;
  usedStorageBytes: number;
  maxStorageBytes: number;
  maxFileSizeBytes: number;
  hasPassword?: boolean;
  linkedProviders?: string[];
  avatarUrl?: string | null;
  lastLoginAtUtc?: string | null;
  currentDevice?: string | null;
  isAdmin?: boolean;
  trialEndsAtUtc?: string | null;
  isTrialActive?: boolean;
  trialExpired?: boolean;
}

export interface AdminOverviewResponse {
  adminEmail: string;
  environment: string;
  totalUsers: number;
  verifiedUsers: number;
  totalBooks: number;
  trashedBooks: number;
  totalStorageBytes: number;
  paymentOrdersCount: number;
  paidOrdersCount: number;
  totalRevenueInr: number;
  estimatedGatewayFeeInr: number;
  netEarningsInr: number;
  suggestionsCount: number;
  newSuggestionsCount: number;
  databaseMode: string;
  databaseConnected: boolean;
  databaseSizeBytes: number;
  databaseLimitBytes: number;
  storageMode: string;
  storageLimitBytes: number;
  emailConfigured: boolean;
  emailProvider: string;
  emailsSentToday: number;
  emailDailyLimit: number;
  googleOAuthConfigured: boolean;
  checkedAtUtc: string;
}

export interface AdminUserDto {
  id: string;
  fullName: string;
  email: string;
  plan: string;
  isEmailVerified: boolean;
  booksCount: number;
  usedStorageBytes: number;
  createdAtUtc: string;
  lastLoginAtUtc?: string | null;
}

export interface AdminOrderDto {
  id: string;
  payerEmail: string;
  plan: string;
  currency: string;
  amountInr: number;
  amountUsdCents: number;
  status: string;
  gatewayOrderId?: string | null;
  gatewayPaymentId?: string | null;
  paidAtUtc?: string | null;
  createdAtUtc: string;
}

export interface AdminSuggestionDto {
  id: string;
  senderName?: string | null;
  senderEmail?: string | null;
  category: string;
  message: string;
  attachmentFileName?: string | null;
  attachmentDataUrl?: string | null;
  status: "New" | "Reviewed" | "Resolved" | string;
  createdAtUtc: string;
}

export interface HealthStatusResponse {
  status: string;
  service: string;
  environment: string;
  databaseMode: string;
  storageMode: string;
  timestampUtc: string;
}

export interface AuthResponse {
  accessToken: string;
  user: UserProfile;
}

export type BillingPlanId = "monthly" | "six_month";

export interface CheckoutIntentResponse {
  orderId: string;
  plan: BillingPlanId;
  currency: string;
  amountInr: number;
  amountUsd: string;
  amountPaise?: number | null;
  discountApplied: boolean;
  boundEmail: string;
  boundName: string;
  singleSessionLocked: boolean;
  deviceLabel?: string | null;
  gatewayConfigured: boolean;
  razorpayKeyId?: string | null;
  razorpayOrderId?: string | null;
  status: string;
  message: string;
}

export interface VerifyRazorpayPaymentResponse {
  ok: boolean;
  plan: string;
  orderId: string;
  paymentId: string;
  message: string;
}

export interface BookItem {
  id: string;
  title: string;
  author: string | null;
  format: "pdf" | "epub" | "txt";
  originalFileName: string;
  sizeBytes: number;
  createdAtUtc: string;
}

export interface RequestUploadUrlResponse {
  bookId: string;
  uploadUrl: string;
  objectKey: string;
}

export interface DownloadUrlResponse {
  downloadUrl: string;
  expiresAtUtc: string;
}
