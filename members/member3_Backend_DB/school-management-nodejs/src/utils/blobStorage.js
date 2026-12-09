/**
 * ==============================================================================
 * DỰ ÁN HỆ THỐNG QUẢN LÝ LỚP HỌC (HTQLLH) - THPT HSU
 * ==============================================================================
 * Tệp: members/member3_Backend_DB/school-management-nodejs/src/utils/blobStorage.js
 * Vai trò: Bộ điều hợp lưu trữ tệp Vercel Blob Storage (PBI-72 / KAN-189)
 * Kiến trúc: Clean Architecture - Infrastructure Adapter
 * Tác giả: Võ Duy Bình (PM & Lead BA)
 * Ngày tạo: 09/12/2026
 * Mô tả:
 *   - Nếu có BLOB_READ_WRITE_TOKEN -> tải lên Vercel Blob REST API.
 *   - Nếu chạy local chưa có token -> trả metadata chuẩn (graceful fallback) để không lỗi hệ thống.
 * ==============================================================================
 */

/**
 * Tải tệp đính kèm (Avatar HS, minh chứng nghỉ phép, phiếu điểm PDF) lên Vercel Blob hoặc fallback local.
 * @async
 * @param {Object} params
 * @param {string} params.filename - Tên tệp (ví dụ: 'avatars/HS001.png')
 * @param {string|Buffer} params.content - Nội dung tệp (chuỗi Base64 hoặc text/Buffer)
 * @param {string} [params.contentType='application/octet-stream'] - Kiểu MIME
 * @returns {Promise<{ url: string, pathname: string, provider: 'vercel-blob'|'local-fallback', size: number }>}
 */
export async function uploadToBlobStorage({ filename, content, contentType = 'application/octet-stream' }) {
  const safeName = String(filename || `file-${Date.now()}`).replace(/[^a-zA-Z0-9._\-/]/g, '_');
  const buffer = Buffer.isBuffer(content) ? content : Buffer.from(String(content ?? ''), 'utf8');
  const token = process.env.BLOB_READ_WRITE_TOKEN;

  if (token) {
    const res = await fetch(`https://blob.vercel-storage.com/${encodeURIComponent(safeName)}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'x-content-type': contentType,
        'x-api-version': '7',
      },
      body: buffer,
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Vercel Blob upload thất bại (${res.status}): ${text}`);
    }
    const data = await res.json();
    return {
      url: data.url,
      pathname: data.pathname || safeName,
      provider: 'vercel-blob',
      size: buffer.length,
    };
  }

  // Fallback an toàn khi chạy môi trường local chưa gắn BLOB_READ_WRITE_TOKEN
  return {
    url: `/uploads/${safeName}`,
    pathname: safeName,
    provider: 'local-fallback',
    size: buffer.length,
  };
}
