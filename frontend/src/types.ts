export interface User {
  id: number
  username: string
  role: 'admin' | 'operator'
  is_active: boolean
  created_at: string
}

export interface Product {
  wid: string
  ean: string
  manufacturing_date: string
  expiry_date: string
  created_at?: string
}

export interface ValidationResult {
  event_id: number
  product: Product
  verified_by: string
  verified_at: string
  image_url: string | null
  ai_result: {
    manufacturing_date?: string | null
    expiry_date?: string | null
    match_status?: 'MATCH' | 'MISMATCH' | 'UNABLE_TO_EXTRACT'
  } | null
}

export interface ReportRow {
  id: number
  wid: string
  ean: string | null
  manufacturing_date: string | null
  expiry_date: string | null
  verified_by: string
  verified_at: string
  has_image: boolean
  ai_match: string | null
}

export interface ReportResponse {
  total: number
  page: number
  page_size: number
  pages: number
  data: ReportRow[]
}

export interface UploadResponse {
  total_processed: number
  errors: number
  message: string
}

export interface UploadJob {
  id: string
  status: string
  meta: {
    processed?: number
    total_processed?: number
    errors?: number
    enqueued_by?: string
  }
}
