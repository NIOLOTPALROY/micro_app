import type {
  AgentApplicationPage,
  DisbursementProof,
  EmployeeUser,
  MemberPortalDashboard,
  PersonalLoanApplication,
} from "./types";

const configuredApiBaseUrl =
  process.env.EXPO_PUBLIC_API_BASE_URL?.trim() || "http://10.0.2.2:3001";
const normalizedApiBaseUrl = configuredApiBaseUrl.replace(/\/+$/, "");
const API_BASE_URL = /\/api$/i.test(normalizedApiBaseUrl)
  ? normalizedApiBaseUrl
  : `${normalizedApiBaseUrl}/api`;

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

function getApiErrorMessage(body: unknown, status: number): string {
  if (body && typeof body === "object") {
    if ("message" in body && typeof body.message === "string") {
      return body.message;
    }
    if ("error" in body && typeof body.error === "string") {
      return body.error;
    }
  }
  return `Request failed (${status})`;
}

async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  let response: Response;
  const requestUrl = `${API_BASE_URL}${path}`;
  try {
    response = await fetch(requestUrl, {
      ...options,
      credentials: "include",
      headers: {
        Accept: "application/json",
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...options.headers,
      },
    });
  } catch (error) {
    throw new Error(
      `Could not connect to the API at ${requestUrl}${error instanceof Error ? ` (${error.message})` : ""}. Check the server and EXPO_PUBLIC_API_BASE_URL.`,
      { cause: error },
    );
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch (error) {
    if (!response.ok) {
      throw new ApiError(`Request failed (${response.status})`, response.status);
    }
    throw new Error("The API returned an invalid response.", { cause: error });
  }
  if (!response.ok) {
    throw new ApiError(getApiErrorMessage(body, response.status), response.status);
  }
  return body as T;
}

function requestMultipart<T>(path: string, body: FormData): Promise<T> {
  const requestUrl = `${API_BASE_URL}${path}`;
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", requestUrl);
    xhr.withCredentials = true;
    xhr.timeout = 120_000;
    xhr.setRequestHeader("Accept", "application/json");
    xhr.onload = () => {
      let responseBody: unknown;
      try {
        responseBody = JSON.parse(xhr.responseText);
      } catch (error) {
        if (xhr.status < 200 || xhr.status >= 300) {
          reject(new ApiError(`Request failed (${xhr.status})`, xhr.status));
        } else {
          reject(new Error("The API returned an invalid response.", { cause: error }));
        }
        return;
      }

      if (xhr.status < 200 || xhr.status >= 300) {
        reject(new ApiError(getApiErrorMessage(responseBody, xhr.status), xhr.status));
        return;
      }
      resolve(responseBody as T);
    };
    xhr.onerror = () => {
      reject(
        new Error(
          `Could not connect to the API at ${requestUrl} (${xhr.statusText || "network request failed"}). Check the server and EXPO_PUBLIC_API_BASE_URL.`,
        ),
      );
    };
    xhr.ontimeout = () => {
      reject(new Error(`The API request timed out at ${requestUrl}.`));
    };
    xhr.onabort = () => {
      reject(new Error("The API upload was cancelled."));
    };
    xhr.send(body);
  });
}

export const authApi = {
  login(identifier: string, password: string) {
    return request<{ message: string; user: EmployeeUser }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ identifier, password }),
    });
  },

  requestMemberActivationOtp(mobile: string) {
    return request<{ message: string }>("/auth/member-activation/request", {
      method: "POST",
      body: JSON.stringify({ mobile }),
    });
  },

  activateMemberPassword(input: { mobile: string; code: string; password: string }) {
    return request<{ message: string }>("/auth/member-activation/verify", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  currentUser() {
    return request<{ user: EmployeeUser }>("/auth/me");
  },

  logout() {
    return request<{ message: string }>("/auth/logout", { method: "POST" });
  },
};

export const memberPortalApi = {
  getDashboard() {
    return request<MemberPortalDashboard>("/member-portal/dashboard");
  },
};

export const loanAgentApi = {
  listApplications(input: {
    page: number;
    limit: number;
    search?: string;
    status?: string;
  }) {
    const query = new URLSearchParams({
      page: String(input.page),
      limit: String(input.limit),
    });
    if (input.search) query.set("search", input.search);
    if (input.status) query.set("status", input.status);
    return request<AgentApplicationPage>(`/mobile/loan-applications?${query}`);
  },

  getApplication(id: string) {
    return request<{ application: PersonalLoanApplication }>(
      `/personal-loan-applications/${encodeURIComponent(id)}`,
    );
  },

  getProof(id: string) {
    return request<{ proof: DisbursementProof | null }>(
      `/personal-loan-applications/${encodeURIComponent(id)}/disbursement-proof`,
    );
  },

  async uploadProof(
    id: string,
    image: { uri: string; name: string; contentType: string; fileSize: number },
  ) {
    const form = new FormData();
    form.append("file", {
      uri: image.uri,
      name: image.name,
      type: image.contentType,
    });
    return requestMultipart<{ proof: DisbursementProof }>(
      `/mobile/loan-applications/${encodeURIComponent(id)}/disbursement-proof/upload-image`,
      form,
    );
  },
};
