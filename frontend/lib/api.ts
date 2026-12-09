export const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "https://atad-form.onrender.com";

export type ProfileSet = {
  id: number;
  name: string;
  full_name: string;
  position: string;
  department: string;
  document_number: string;
  document_date: string;
  reference: string;
  is_active: boolean;
  created_at: string;
};

export type ProfileInput = Omit<ProfileSet, "id" | "is_active" | "created_at"> & {
  is_active?: boolean;
};

export type ContentTemplate = {
  id: number;
  name: string;
  category: string;
  content: string;
  created_at: string;
  updated_at: string;
};

export type RequestItem = {
  text: string;
  image_id: number | null;
};

export type UploadedImage = {
  id: number;
  url: string;
  original_name: string;
};

export type Unit = {
  id: number;
  name: string;
  created_at: string;
  updated_at: string;
};

export type SampleDataLine = {
  label: string;
  value: string;
};

export type SampleDataCard = {
  id: number;
  name: string;
  lines: SampleDataLine[];
  created_at: string;
  updated_at: string;
};

export type SampleDataInput = {
  name: string;
  lines: SampleDataLine[];
};

export type Department = {
  id: number;
  name: string;
  image_count: number;
  created_at: string;
  updated_at: string;
};

export type EvidenceImage = {
  id: number;
  department_id: number;
  file_name: string;
  file_type: string;
  file_size: number;
  created_at: string;
  url: string;
};

export type StockRow = {
  product: string;
  image_url: string | null;
  office: string;
  quantity: number;
};

export type StockData = {
  rows: StockRow[];
  sheet_name: string;
  source_url: string;
  fetched_at: string;
  product_count: number;
  images_ready: boolean;
};

export type Submission = {
  id: number;
  title: string;
  profile_id: number | null;
  profile_name: string;
  full_name: string;
  position: string;
  department: string;
  document_number: string;
  document_date: string;
  reference: string;
  content: string;
  requests: RequestItem[];
  reason: string;
  reason_image_id: number | null;
  docx_path: string | null;
  created_at: string;
  updated_at: string;
};

export type SubmissionInput = Omit<
  Submission,
  "id" | "docx_path" | "created_at" | "updated_at"
>;

const TRANSIENT_STATUS = new Set([502, 503, 504]);
const RETRY_DELAYS_MS = [1000, 2000, 4000, 8000, 8000, 8000, 8000, 8000];
const SERVER_UNAVAILABLE_MESSAGE =
  "Không kết nối được máy chủ. Máy chủ có thể đang khởi động, vui lòng thử lại sau ít phút.";

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Render (free tier) ngủ sau một thời gian không dùng. Khi tỉnh dậy, proxy trả 502
 * không kèm header CORS nên trình duyệt báo lỗi CORS. Các yêu cầu đọc (GET/HEAD)
 * được thử lại với backoff để vượt qua khoảng thời gian khởi động này.
 */
async function fetchWithRetry(url: string, options: RequestInit): Promise<Response> {
  const method = (options.method ?? "GET").toUpperCase();
  const retryable = method === "GET" || method === "HEAD";

  for (let attempt = 0; ; attempt += 1) {
    let response: Response | null = null;
    try {
      response = await fetch(url, options);
    } catch {
      if (!retryable || attempt >= RETRY_DELAYS_MS.length) {
        throw new Error(SERVER_UNAVAILABLE_MESSAGE);
      }
    }

    if (response) {
      if (!retryable || !TRANSIENT_STATUS.has(response.status)) return response;
      if (attempt >= RETRY_DELAYS_MS.length) {
        throw new Error(SERVER_UNAVAILABLE_MESSAGE);
      }
    }

    await sleep(RETRY_DELAYS_MS[attempt]);
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetchWithRetry(`${API_URL}${path}`, {
    ...options,
    headers: {
      ...(options.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...options.headers,
    },
    cache: "no-store",
  });
  if (!response.ok) {
    let message = "Có lỗi xảy ra, vui lòng thử lại.";
    try {
      const data = await response.json();
      if (typeof data.detail === "string") message = data.detail;
      else if (Array.isArray(data.detail) && data.detail[0]?.msg) message = data.detail[0].msg;
    } catch {
      /* keep default message */
    }
    throw new Error(message);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export const api = {
  profiles: {
    list: () => request<ProfileSet[]>("/api/profiles"),
    create: (data: ProfileInput) =>
      request<ProfileSet>("/api/profiles", { method: "POST", body: JSON.stringify(data) }),
    update: (id: number, data: Partial<ProfileInput>) =>
      request<ProfileSet>(`/api/profiles/${id}`, { method: "PUT", body: JSON.stringify(data) }),
    remove: (id: number) => request<void>(`/api/profiles/${id}`, { method: "DELETE" }),
    activate: (id: number) => request<ProfileSet>(`/api/profiles/${id}/activate`, { method: "POST" }),
  },
  templates: {
    list: (q = "", category = "") => {
      const params = new URLSearchParams();
      if (q) params.set("q", q);
      if (category) params.set("category", category);
      const query = params.toString();
      return request<ContentTemplate[]>(`/api/templates${query ? `?${query}` : ""}`);
    },
    categories: () => request<string[]>("/api/templates/categories"),
    create: (data: { name: string; category: string; content: string }) =>
      request<ContentTemplate>("/api/templates", { method: "POST", body: JSON.stringify(data) }),
    update: (id: number, data: Partial<{ name: string; category: string; content: string }>) =>
      request<ContentTemplate>(`/api/templates/${id}`, { method: "PUT", body: JSON.stringify(data) }),
    remove: (id: number) => request<void>(`/api/templates/${id}`, { method: "DELETE" }),
  },
  submissions: {
    list: () => request<Submission[]>("/api/submissions"),
    get: (id: number) => request<Submission>(`/api/submissions/${id}`),
    create: (data: SubmissionInput) =>
      request<Submission>("/api/submissions", { method: "POST", body: JSON.stringify(data) }),
    update: (id: number, data: SubmissionInput) =>
      request<Submission>(`/api/submissions/${id}`, { method: "PUT", body: JSON.stringify(data) }),
    duplicate: (id: number) =>
      request<Submission>(`/api/submissions/${id}/duplicate`, { method: "POST" }),
    remove: (id: number) => request<void>(`/api/submissions/${id}`, { method: "DELETE" }),
    docxUrl: (id: number, download = false) =>
      `${API_URL}/api/submissions/${id}/docx?download=${download}`,
    docxBlob: async (id: number) => {
      const response = await fetch(`${API_URL}/api/submissions/${id}/docx?download=false`);
      if (!response.ok) {
        let message = "Không tạo được file DOCX";
        try {
          const data = await response.json();
          if (typeof data.detail === "string") message = data.detail;
        } catch {
          /* giữ thông báo mặc định */
        }
        throw new Error(`${message} (mã ${response.status})`);
      }
      return response.blob();
    },
  },
  stock: {
    list: (url = "") => {
      const params = new URLSearchParams();
      if (url) params.set("url", url);
      const query = params.toString();
      return request<StockData>(`/api/stock${query ? `?${query}` : ""}`);
    },
    imageUrl: (path: string | null) => {
      if (!path) return null;
      return path.startsWith("http") ? path : `${API_URL}${path}`;
    },
  },
  units: {
    list: () => request<Unit[]>("/api/units"),
    create: (name: string) =>
      request<Unit>("/api/units", { method: "POST", body: JSON.stringify({ name }) }),
    update: (id: number, name: string) =>
      request<Unit>(`/api/units/${id}`, { method: "PUT", body: JSON.stringify({ name }) }),
    remove: (id: number) => request<void>(`/api/units/${id}`, { method: "DELETE" }),
  },
  unitMapping: {
    list: () => request<Record<string, string>>("/api/unit-mapping"),
    save: (mapping: Record<string, string>) =>
      request<Record<string, string>>("/api/unit-mapping", {
        method: "PUT",
        body: JSON.stringify({ mapping }),
      }),
  },
  sampleData: {
    list: () => request<SampleDataCard[]>("/api/sample-data"),
    create: (data: SampleDataInput) =>
      request<SampleDataCard>("/api/sample-data", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    update: (id: number, data: SampleDataInput) =>
      request<SampleDataCard>(`/api/sample-data/${id}`, {
        method: "PUT",
        body: JSON.stringify(data),
      }),
    remove: (id: number) => request<void>(`/api/sample-data/${id}`, { method: "DELETE" }),
  },
  departments: {
    list: () => request<Department[]>("/api/departments"),
    create: (name: string) =>
      request<Department>("/api/departments", {
        method: "POST",
        body: JSON.stringify({ name }),
      }),
    update: (id: number, name: string) =>
      request<Department>(`/api/departments/${id}`, {
        method: "PUT",
        body: JSON.stringify({ name }),
      }),
    remove: (id: number) =>
      request<void>(`/api/departments/${id}`, { method: "DELETE" }),
    images: (departmentId: number) =>
      request<EvidenceImage[]>(`/api/departments/${departmentId}/images`),
    upload: (departmentId: number, files: File[]) => {
      const form = new FormData();
      files.forEach((file) => form.append("files", file));
      return request<EvidenceImage[]>(`/api/departments/${departmentId}/images`, {
        method: "POST",
        body: form,
      });
    },
    removeImage: (departmentId: number, imageId: number) =>
      request<void>(`/api/departments/${departmentId}/images/${imageId}`, {
        method: "DELETE",
      }),
    fileUrl: (path: string) => (path.startsWith("http") ? path : `${API_URL}${path}`),
  },
  bienBan: {
    buildUrl: () => `${API_URL}/api/bien-ban`,
    build: async (date: string, items: { product: string; unit: string; quantity: string }[]) => {
      const response = await fetch(`${API_URL}/api/bien-ban`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, items }),
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Không tạo được biên bản giao nhận");
      const filename = /filename="?([^";]+)"?/.exec(response.headers.get("Content-Disposition") || "")?.[1] || "bien-ban-giao-nhan.docx";
      return { blob: await response.blob(), filename };
    },
  },
  uploads: {
    create: async (file: File) => {
      const form = new FormData();
      form.append("file", file);
      return request<UploadedImage>("/api/uploads", { method: "POST", body: form });
    },
    get: (id: number) => request<UploadedImage>(`/api/uploads/id/${id}`),
    remove: (id: number) =>
      request<{ deleted: boolean; reason: string }>(`/api/uploads/${id}`, { method: "DELETE" }),
    url: (path: string) => (path.startsWith("http") ? path : `${API_URL}${path}`),
  },
};
