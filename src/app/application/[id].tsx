import { useCallback, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { SafeAreaView } from "react-native-safe-area-context";
import { ActionButton } from "../../components/ActionButton";
import { ApiError, loanAgentApi } from "../../api/client";
import type { DisbursementProof, PersonalLoanApplication } from "../../api/types";
import { useAuth } from "../../providers/AuthProvider";
import { colors } from "../../theme";

const MAX_PROOF_BYTES = 10 * 1024 * 1024;
const allowedContentTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

function formatCurrency(value: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);
}

function formatDate(value?: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.valueOf())
    ? value
    : new Intl.DateTimeFormat("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      }).format(date);
}

function DetailRow({ label, value }: { label: string; value?: string | number | null }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value || "—"}</Text>
    </View>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.sectionContent}>{children}</View>
    </View>
  );
}

export default function ApplicationDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, expireSession } = useAuth();
  const [application, setApplication] = useState<PersonalLoanApplication | null>(null);
  const [proof, setProof] = useState<DisbursementProof | null>(null);
  const [selectedProof, setSelectedProof] = useState<{
    applicationId: string;
    asset: ImagePicker.ImagePickerAsset;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canUpload = Boolean(user?.permissions.includes("personal_loans.update"));
  const image = selectedProof?.applicationId === id ? selectedProof.asset : null;

  const loadApplication = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const response = await loanAgentApi.getApplication(id);
      setApplication(response.application);
      if (response.application.disbursementProofStatus === "Uploaded") {
        const proofResponse = await loanAgentApi.getProof(id);
        setProof(proofResponse.proof);
      } else {
        setProof(null);
      }
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) {
        expireSession();
        router.replace("/");
      } else {
        setError(reason instanceof Error ? reason.message : "Could not load this application.");
      }
    } finally {
      setLoading(false);
    }
  }, [id, expireSession]);

  useFocusEffect(useCallback(() => {
    if (!user) {
      router.replace("/");
      return;
    }
    void loadApplication();
  }, [user, loadApplication]));

  const selectImage = async (useCamera: boolean) => {
    setError(null);
    try {
      if (useCamera) {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          setError("Camera access is needed to photograph the loan delivery.");
          return;
        }
      } else {
        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) {
          setError("Photo access is needed to select the loan delivery image.");
          return;
        }
      }

      const result = useCamera
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.75 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.75 });
      if (!result.canceled) {
        const selected = result.assets[0];
        if (!selected) return;
        const type = selected.mimeType?.toLowerCase();
        if (!type || !allowedContentTypes.has(type)) {
          setError("Choose a JPEG, PNG, or WebP image.");
          return;
        }
        if (typeof selected.fileSize !== "number" || selected.fileSize <= 0) {
          setError("The selected image size could not be read. Please choose another photo.");
          return;
        }
        if (selected.fileSize > MAX_PROOF_BYTES) {
          setError("Choose an image smaller than 10 MB.");
          return;
        }
        setSelectedProof({ applicationId: id ?? "", asset: selected });
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not open the image picker.");
    }
  };

  const chooseImageSource = () => {
    Alert.alert("Add delivery proof", "Take a new photo or select an existing image.", [
      { text: "Take photo", onPress: () => void selectImage(true) },
      { text: "Choose from gallery", onPress: () => void selectImage(false) },
      { text: "Cancel", style: "cancel" },
    ]);
  };

  const uploadImage = async () => {
    if (!id || !image || !canUpload) return;
    setUploading(true);
    setError(null);
    try {
      const fileSize = image.fileSize;
      const type = image.mimeType?.toLowerCase();
      if (
        !type ||
        !allowedContentTypes.has(type) ||
        typeof fileSize !== "number" ||
        fileSize <= 0 ||
        fileSize > MAX_PROOF_BYTES
      ) {
        throw new Error("Choose a JPEG, PNG, or WebP image smaller than 10 MB.");
      }
      const extension = type === "image/png" ? "png" : type === "image/webp" ? "webp" : "jpg";
      await loanAgentApi.uploadProof(id, {
        uri: image.uri,
        name: `loan-proof-${Date.now()}.${extension}`,
        contentType: type,
        fileSize,
      });
      setSelectedProof(null);
      await loadApplication();
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) {
        expireSession();
        router.replace("/");
      } else {
        setError(reason instanceof Error ? reason.message : "Proof upload failed. Please try again.");
      }
    } finally {
      setUploading(false);
    }
  };

  if (loading && !application) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}><ActivityIndicator size="large" color={colors.primary} /></View>
      </SafeAreaView>
    );
  }

  if (!application) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.page}>
          <Pressable onPress={() => router.back()} style={styles.backButton}>
            <Text style={styles.backText}>‹  Applications</Text>
          </Pressable>
          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          <ActionButton label="Try again" onPress={() => void loadApplication()} />
        </View>
      </SafeAreaView>
    );
  }

  const isPendingDisbursement = application.status === "Pending Disbursement";
  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <Text style={styles.backText}>‹  Applications</Text>
        </Pressable>

        <View style={styles.hero}>
          <Text style={styles.eyebrow}>APPLICATION {application.id}</Text>
          <Text style={styles.name}>{application.applicantName}</Text>
          <Text style={styles.memberLine}>{application.memberId} · {application.branch}</Text>
          <View style={styles.loanAmount}>
            <Text style={styles.amountLabel}>REQUESTED LOAN</Text>
            <Text style={styles.amount}>{formatCurrency(application.requestedAmount)}</Text>
          </View>
        </View>

        <Section title="Member details">
          <DetailRow label="Mobile number" value={application.mobileNumber} />
          <DetailRow label="Address" value={application.member?.address} />
          <DetailRow label="KYC status" value={application.member?.kycStatus} />
        </Section>

        <Section title="Loan details">
          <DetailRow label="Product" value={application.loan?.product} />
          <DetailRow label="Purpose" value={application.purpose} />
          <DetailRow label="Tenure" value={application.loan ? `${application.loan.duration} ${application.loan.durationUnit}` : "—"} />
          <DetailRow label="Repayment" value={application.repayment?.frequency} />
          <DetailRow label="First instalment" value={formatDate(application.repayment?.firstRepaymentDate)} />
          <DetailRow label="Application date" value={formatDate(application.applicationDate)} />
        </Section>

        <Section title="Review history">
          <DetailRow label="Application decision" value={application.applicationDecision} />
          <DetailRow label="Reviewed by" value={application.applicationDecisionByName} />
          <DetailRow label="Decision date" value={formatDate(application.applicationDecisionAt)} />
          <DetailRow label="Disbursement decision" value={application.disbursementDecision} />
          <DetailRow label="Disbursement reviewer" value={application.disbursementDecisionByName} />
          {application.activity?.map((activity, index) => (
            <View key={`${activity.date}-${index}`} style={styles.activity}>
              <View style={styles.activityDot} />
              <View style={styles.activityText}>
                <Text style={styles.activityTitle}>{activity.action}</Text>
                <Text style={styles.activityMeta}>{activity.actor} · {formatDate(activity.date)}</Text>
                {activity.note ? <Text style={styles.activityNote}>{activity.note}</Text> : null}
              </View>
            </View>
          ))}
        </Section>

        <Section title="Delivery proof">
          <Text style={styles.proofDescription}>
            Take or choose a photo that confirms this loan was delivered to the named member.
          </Text>
          {proof?.downloadUrl ? (
            <View style={styles.proofPreview}>
              <Image source={{ uri: proof.downloadUrl }} style={styles.previewImage} resizeMode="cover" />
              <Text style={styles.proofMeta}>Uploaded by {proof.uploadedByName} · {formatDate(proof.uploadedAt)}</Text>
            </View>
          ) : (
            <View style={styles.proofStatus}>
              <Text style={styles.proofStatusLabel}>Current proof</Text>
              <Text style={styles.proofStatusValue}>
                {application.disbursementProofStatus ?? "Not uploaded"}
              </Text>
            </View>
          )}
          {isPendingDisbursement && canUpload ? (
            <>
              {image ? (
                <View style={styles.selectedImageWrap}>
                  <Image source={{ uri: image.uri }} style={styles.previewImage} resizeMode="cover" />
                  <Text style={styles.proofMeta}>
                    Photo selected · {((image.fileSize ?? 0) / (1024 * 1024)).toFixed(1)} MB
                  </Text>
                </View>
              ) : null}
              <View style={styles.actionGroup}>
                <ActionButton
                  label={image ? "Choose another photo" : "Take or choose a photo"}
                  variant="secondary"
                  disabled={uploading}
                  onPress={chooseImageSource}
                />
                {image ? (
                  <ActionButton
                    label="Upload delivery proof"
                    busy={uploading}
                    onPress={() => void uploadImage()}
                  />
                ) : null}
              </View>
            </>
          ) : null}
          {isPendingDisbursement && !canUpload ? (
            <Text style={styles.permissionNotice}>
              Your employee account needs personal_loans.update permission to upload proof.
            </Text>
          ) : null}
          {!isPendingDisbursement ? (
            <Text style={styles.permissionNotice}>
              Proof uploads are available when an application is pending disbursement.
            </Text>
          ) : null}
          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        </Section>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.page },
  centered: { flex: 1, alignItems: "center", justifyContent: "center" },
  page: { padding: 20, paddingBottom: 34 },
  backButton: { paddingVertical: 8, alignSelf: "flex-start" },
  backText: { color: colors.primary, fontSize: 14, fontWeight: "800" },
  hero: { backgroundColor: colors.ink, borderRadius: 22, padding: 20, marginVertical: 12 },
  eyebrow: { color: "#A6E5D3", fontSize: 10, letterSpacing: 1.5, fontWeight: "800" },
  name: { color: "#FFFFFF", fontSize: 25, fontWeight: "800", marginTop: 10 },
  memberLine: { color: "#C3D0DD", fontSize: 13, marginTop: 5 },
  loanAmount: { borderTopWidth: 1, borderColor: "rgba(255,255,255,0.18)", marginTop: 19, paddingTop: 15 },
  amountLabel: { color: "#C3D0DD", fontSize: 10, letterSpacing: 1.2, fontWeight: "700" },
  amount: { color: "#FFFFFF", fontSize: 27, fontWeight: "800", marginTop: 4 },
  section: { backgroundColor: colors.surface, borderRadius: 18, padding: 17, marginBottom: 14, borderWidth: 1, borderColor: colors.border },
  sectionTitle: { color: colors.ink, fontSize: 16, fontWeight: "800", marginBottom: 12 },
  sectionContent: { gap: 11 },
  detailRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 18 },
  detailLabel: { color: colors.muted, fontSize: 12, flex: 1 },
  detailValue: { color: colors.ink, fontSize: 12, fontWeight: "700", flex: 1, textAlign: "right" },
  activity: { borderTopWidth: 1, borderColor: colors.border, paddingTop: 12, flexDirection: "row", gap: 9 },
  activityDot: { width: 8, height: 8, borderRadius: 4, marginTop: 4, backgroundColor: colors.primary },
  activityText: { flex: 1 },
  activityTitle: { color: colors.ink, fontSize: 12, fontWeight: "700" },
  activityMeta: { color: colors.muted, fontSize: 11, marginTop: 4 },
  activityNote: { color: colors.ink, fontSize: 12, marginTop: 5 },
  proofDescription: { color: colors.muted, fontSize: 13, lineHeight: 20, marginBottom: 13 },
  proofStatus: { flexDirection: "row", justifyContent: "space-between", padding: 12, borderRadius: 12, backgroundColor: colors.page, marginBottom: 13 },
  proofStatusLabel: { color: colors.muted, fontSize: 12 },
  proofStatusValue: { color: colors.ink, fontSize: 12, fontWeight: "800" },
  proofPreview: { marginBottom: 14 },
  selectedImageWrap: { marginBottom: 12 },
  previewImage: { width: "100%", height: 220, borderRadius: 14, backgroundColor: colors.page },
  proofMeta: { color: colors.muted, fontSize: 11, marginTop: 7 },
  actionGroup: { gap: 9, marginTop: 3 },
  permissionNotice: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 12 },
  error: { color: colors.danger, backgroundColor: colors.dangerBg, borderRadius: 12, padding: 12, marginVertical: 10, lineHeight: 20 },
});
