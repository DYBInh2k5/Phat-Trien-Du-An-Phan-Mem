/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/utils/redisCache.js
 * Vai trò: Bộ nhớ đệm Upstash Redis REST kèm In-Memory TTL Fallback (PBI-74 / KAN-191)
 * Kiến trúc: Clean Architecture - Infrastructure Cache Adapter
 * Tác giả: Võ Duy Bình (PM & Lead BA)
 * Ngày tạo: 09/12/2026
 * ==============================================================================
 */

const memoryStore = new Map();

/**
 * Lớp RedisCacheAdapter hỗ trợ Upstash Redis REST API và tự động fallback bộ nhớ tạm có TTL.
 */
export class RedisCacheAdapter {
  /**
   * Lấy giá trị từ Redis (hoặc In-Memory fallback).
   * @async
   * @param {string} key - Khóa cache
   * @returns {Promise<any|null>}
   */
  async get(key) {
    const url = process.env.UPSTASH_REDIS_REST_URL;
    const token = process.env.UPSTASH_REDIS_REST_TOKEN;
    if (url && token) {
      try {
        const res = await fetch(`${url}/get/${encodeURIComponent(key)}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          return data.result != null ? JSON.parse(data.result) : null;
        }
      } catch {
        // Fallback sang memory nếu Upstash tạm gián đoạn
      }
    }

    const entry = memoryStore.get(key);
    if (!entry) return null;
    if (entry.expiresAt && Date.now() > entry.expiresAt) {
      memoryStore.delete(key);
      return null;
    }
    return entry.value;
  }

  /**
   * Lưu giá trị vào cache kèm thời gian sống (TTL giây).
   * @async
   * @param {string} key - Khóa cache
   * @param {any} value - Dữ liệu JSON-serializable
   * @param {number} [ttlSeconds=60] - Thời gian hết hạn (giây)
   * @returns {Promise<boolean>}
   */
  async set(key, value, ttlSeconds = 60) {
    const url = process.env.UPSTASH_REDIS_REST_URL;
    const token = process.env.UPSTASH_REDIS_REST_TOKEN;
    if (url && token) {
      try {
        const serialized = JSON.stringify(value);
        await fetch(`${url}/set/${encodeURIComponent(key)}/${encodeURIComponent(serialized)}?EX=${ttlSeconds}`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // Bỏ qua lỗi mạng Upstash
      }
    }

    memoryStore.set(key, {
      value,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
    return true;
  }

  /**
   * Xóa khóa cache khi dữ liệu thay đổi (Cache Invalidation).
   * @async
   * @param {string} key - Khóa cache
   */
  async del(key) {
    memoryStore.delete(key);
    const url = process.env.UPSTASH_REDIS_REST_URL;
    const token = process.env.UPSTASH_REDIS_REST_TOKEN;
    if (url && token) {
      try {
        await fetch(`${url}/del/${encodeURIComponent(key)}`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // ignore
      }
    }
  }
}

export const redisCache = new RedisCacheAdapter();
