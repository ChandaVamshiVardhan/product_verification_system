import axios from 'axios'
import type { ReportResponse, UploadResponse, User, ValidationResult } from '../types'

const api = axios.create({ baseURL: '/api' })

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use(
  (r) => r,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem('token')
      localStorage.removeItem('user')
      window.location.href = '/login'
    }
    return Promise.reject(err)
  }
)

export const authApi = {
  login: async (username: string, password: string) => {
    const form = new URLSearchParams({ username, password })
    const { data } = await api.post<{ access_token: string; token_type: string; user: User }>(
      '/auth/login',
      form,
      { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
    )
    return data
  },
  me: () => api.get<User>('/auth/me').then((r) => r.data),
  createUser: (body: { username: string; password: string; role: string }) =>
    api.post<User>('/auth/users', body).then((r) => r.data),
  listUsers: () => api.get<User[]>('/auth/users').then((r) => r.data),
  toggleUser: (id: number) => api.patch<User>(`/auth/users/${id}/toggle`).then((r) => r.data),
}

export const productsApi = {
  upload: (file: File) => {
    const fd = new FormData()
    fd.append('file', file)
    return api.post<UploadResponse>('/products/upload', fd).then((r) => r.data)
  },
  uploadBackground: (file: File) => {
    const fd = new FormData()
    fd.append('file', file)
    return api.post<{ job_id: string }>('/products/upload/background', fd).then((r) => r.data)
  },
  getUploadJob: (jobId: string) => api.get<import('../types').UploadJob>(`/products/upload/job/${encodeURIComponent(jobId)}`).then((r) => r.data),
  listUploadJobs: (limit = 50) => api.get<{ jobs: import('../types').UploadJob[] }>(`/products/upload/jobs`, { params: { limit } }).then((r) => r.data),
  get: (wid: string) => api.get(`/products/${encodeURIComponent(wid)}`).then((r) => r.data),
}

export const validationApi = {
  validate: (wid: string, image?: Blob) => {
    const fd = new FormData()
    fd.append('wid', wid)
    if (image) fd.append('image', image, 'product.jpg')
    return api.post<ValidationResult>('/validation/', fd).then((r) => r.data)
  },
}

export const reportsApi = {
  get: (startDate: string, endDate: string, page = 1, pageSize = 50) =>
    api
      .get<ReportResponse>('/reports/', {
        params: { start_date: startDate, end_date: endDate, page, page_size: pageSize },
      })
      .then((r) => r.data),
  downloadUrl: (startDate: string, endDate: string) =>
    `/api/reports/download?start_date=${startDate}&end_date=${endDate}`,
}
