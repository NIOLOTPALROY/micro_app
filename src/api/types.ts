export type EmployeeUser = {
  id: string;
  email: string;
  name: string;
  role: "admin" | "employee" | "member";
  permissions: string[];
};

export type MemberPortalDashboard = {
  profile: {
    memberNumber: string;
    name: string;
    mobileNumber: string;
    email: string | null;
    registrationStatus: string;
    registrationDate: string;
    branch: string;
  };
  applications: {
    applicationNumber: string;
    status: string;
    requestedAmount: number;
    applicationDate: string;
    submittedAt: string | null;
  }[];
  loans: {
    accountNumber: string;
    applicationNumber: string;
    loanDate: string;
    principal: number;
    payable: number;
    paid: number;
    outstanding: number;
    status: "Active" | "Closed";
    nextDueDate: string | null;
  }[];
  installments: {
    accountNumber: string;
    installmentNumber: number;
    dueDate: string;
    amount: number;
    paidAmount: number;
    outstanding: number;
    status: string;
  }[];
  payments: {
    accountNumber: string;
    date: string;
    amount: number;
    paymentMethod: string;
    reference: string | null;
  }[];
};

export type ApplicationStatus =
  | "Draft"
  | "Pending Verification"
  | "Pending Approval"
  | "Approved"
  | "Pending Disbursement"
  | "Disbursement Rejected"
  | "Rejected"
  | "Returned for Correction"
  | "Disbursed";

export type AgentApplicationSummary = {
  id: string;
  status: ApplicationStatus;
  applicantName: string;
  memberId: string;
  mobileNumber: string;
  branch: string;
  requestedAmount: number;
  applicationDate: string;
  submittedAt: string;
  assignedEmployee: string;
  applicationDecisionByName: string | null;
  applicationDecisionAt: string | null;
  disbursementProofStatus: "Pending Upload" | "Uploaded" | null;
};

export type AgentApplicationPage = {
  data: AgentApplicationSummary[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

export type PersonalLoanApplication = AgentApplicationSummary & {
  purpose: string;
  loan: {
    product: string;
    duration: number;
    durationUnit: string;
    remarks: string;
  };
  member: {
    registrationDate: string;
    kycStatus: string;
    address: string;
  };
  repayment: {
    frequency: string;
    firstRepaymentDate: string;
    numberOfInstalments: number;
  };
  applicationDecision: "Accepted" | "Rejected" | null;
  applicationDecisionByName: string | null;
  applicationDecisionAt: string | null;
  disbursementDecision: "Approved" | "Rejected" | null;
  disbursementDecisionByName: string | null;
  disbursementDecisionAt: string | null;
  activity: { action: string; actor: string; date: string; note?: string }[];
};

export type DisbursementProof = {
  id: string;
  fileName: string;
  contentType: "image/jpeg" | "image/png" | "image/webp";
  fileSize: number;
  status: "Uploaded";
  uploadedByName: string;
  uploadedAt: string;
  downloadUrl: string;
  expiresIn: number;
};

export type ProofUploadForm = {
  method: "POST";
  fileField: string;
  url: string;
  fields: Record<string, string>;
  expiresIn: number;
};

export type ProofUploadResult = {
  proof: {
    id: string;
    status: "Pending Upload" | "Uploaded";
    fileName: string;
  };
  upload: ProofUploadForm;
};
