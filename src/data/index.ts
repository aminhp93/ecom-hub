import { localRepo } from './localRepo'
import { supabaseRepo } from './supabaseRepo'
import type { StoreRepo } from './repo'
import { localDashboardRepo } from './dashboardRepo'
import type { DashboardRepo } from './dashboardRepo'

// Store đọc từ Supabase (Amin 2026-11-29). Quay lại nguồn cũ: đổi supabaseRepo thành localRepo.
export const repo: StoreRepo = supabaseRepo
void localRepo

// Bảng điều khiển (KAN-87): đổi dòng này sang supabaseDashboardRepo khi Amin duyệt.
export const dashboardRepo: DashboardRepo = localDashboardRepo
