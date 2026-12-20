import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { router, useFocusEffect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { ActionButton } from "../components/ActionButton";
import { ApiError, authApi, loanAgentApi } from "../api/client";
import type { AgentApplicationPage, AgentApplicationSummary, ApplicationStatus } from "../api/types";
import { useAuth } from "../providers/AuthProvider";
import { MemberDashboard } from "../components/MemberDashboard";
import { colors } from "../theme";

const filters: { label: string; value?: ApplicationStatus }[] = [
  { label: "All" },
  { label: "To disburse", value: "Pending Disbursement" },
  { label: "Rejected", value: "Disbursement Rejected" },
  { label: "Disbursed", value: "Disbursed" },
];

function formatCurrency(value: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.valueOf())
    ? value
    : new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(date);
}

function statusColors(status: string) {
  if (status === "Pending Disbursement") {
    return { backgroundColor: colors.warningBg, color: colors.warning };
  }
  if (status === "Disbursed") {
    return { backgroundColor: colors.successBg, color: colors.success };
  }
  if (status.includes("Rejected")) {
    return { backgroundColor: colors.dangerBg, color: colors.danger };
  }
  return { backgroundColor: colors.accent, color: colors.primaryDark };
}

function ApplicationCard({ item }: { item: AgentApplicationSummary }) {
  const badge = statusColors(item.status);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open loan application for ${item.applicantName}`}
      onPress={() =>
        router.push({ pathname: "/application/[id]", params: { id: item.id } })
      }
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
    >
      <View style={styles.cardTop}>
        <View style={styles.memberInfo}>
          <Text style={styles.memberName} numberOfLines={1}>{item.applicantName}</Text>
          <Text style={styles.memberCode}>{item.memberId} · {item.branch}</Text>
        </View>
        <View style={[styles.badge, { backgroundColor: badge.backgroundColor }]}>
          <Text style={[styles.badgeText, { color: badge.color }]}>{item.status}</Text>
        </View>
      </View>
      <View style={styles.cardBottom}>
        <View>
          <Text style={styles.amount}>{formatCurrency(item.requestedAmount)}</Text>
          <Text style={styles.meta}>Requested amount</Text>
        </View>
        <View style={styles.cardRight}>
          <Text style={styles.dateText}>{formatDate(item.applicationDate)}</Text>
          <Text style={styles.meta}>
            {item.disbursementProofStatus === "Uploaded" ? "Proof uploaded" : "View details  →"}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

function LoginScreen() {
  const { login, initialError } = useAuth();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [activationMode, setActivationMode] = useState(false);
  const [otpRequested, setOtpRequested] = useState(false);
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);
  const [notice, setNotice] = useState<string | null>(null);

  const submit = async () => {
    if (!identifier.trim() || !password) {
      setError("Enter your work email or registered mobile number and password.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await login(identifier.trim(), password);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not log in.");
    } finally {
      setBusy(false);
    }
  };

  const requestActivationCode = async () => {
    if (!identifier.trim()) {
      setError("Enter the mobile number registered on your member account.");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await authApi.requestMemberActivationOtp(identifier.trim());
      setOtpRequested(true);
      setNotice(result.message);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not request an activation code.");
    } finally {
      setBusy(false);
    }
  };

  const activateAccount = async () => {
    if (!/^\d{6}$/.test(otp)) {
      setError("Enter the 6-digit code sent to your registered WhatsApp number.");
      return;
    }
    if (newPassword.length < 12) {
      setError("Create a password with at least 12 characters.");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await authApi.activateMemberPassword({
        mobile: identifier.trim(),
        code: otp,
        password: newPassword,
      });
      setActivationMode(false);
      setOtpRequested(false);
      setPassword("");
      setOtp("");
      setNewPassword("");
      setNotice(result.message);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not activate member access.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.loginPage}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={styles.brandMark}><Text style={styles.brandMarkText}>M</Text></View>
        <Text style={styles.eyebrow}>MICROFINANCE · MEMBER & FIELD TEAM</Text>
        <Text style={styles.loginTitle}>Welcome back</Text>
        <Text style={styles.loginSubtitle}>
          {activationMode
            ? "Activate member access using a code sent to your registered WhatsApp number."
            : "Sign in with your work email or registered member mobile number."}
        </Text>
        <View style={styles.form}>
          <Text style={styles.inputLabel}>{activationMode ? "Registered mobile number" : "Work email or member mobile"}</Text>
          <TextInput
            autoCapitalize="none"
            autoComplete={activationMode ? "tel" : "email"}
            keyboardType={activationMode ? "phone-pad" : "default"}
            placeholder={activationMode ? "Registered mobile number" : "Email or registered mobile"}
            placeholderTextColor={colors.muted}
            style={styles.input}
            value={identifier}
            onChangeText={setIdentifier}
            returnKeyType="next"
          />
          {activationMode ? (
            <>
              {otpRequested ? (
                <>
                  <Text style={styles.inputLabel}>6-digit WhatsApp code</Text>
                  <TextInput
                    autoCapitalize="none"
                    keyboardType="number-pad"
                    maxLength={6}
                    placeholder="Enter activation code"
                    placeholderTextColor={colors.muted}
                    style={styles.input}
                    value={otp}
                    onChangeText={setOtp}
                  />
                  <Text style={styles.inputLabel}>Create password</Text>
                  <TextInput
                    autoCapitalize="none"
                    autoComplete="new-password"
                    placeholder="At least 12 characters"
                    placeholderTextColor={colors.muted}
                    secureTextEntry
                    style={styles.input}
                    value={newPassword}
                    onChangeText={setNewPassword}
                  />
                  <ActionButton label="Activate member account" busy={busy} onPress={() => void activateAccount()} />
                </>
              ) : (
                <ActionButton label="Send WhatsApp code" busy={busy} onPress={() => void requestActivationCode()} />
              )}
              {notice ? <Text style={styles.successNotice}>{notice}</Text> : null}
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setActivationMode(false);
                  setOtpRequested(false);
                  setError(null);
                  setNotice(null);
                }}
              >
                <Text style={styles.linkText}>Back to sign in</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text style={styles.inputLabel}>Password</Text>
              <TextInput
                autoCapitalize="none"
                autoComplete="password"
                placeholder="Enter your password"
                placeholderTextColor={colors.muted}
                secureTextEntry
                style={styles.input}
                value={password}
                onChangeText={setPassword}
                onSubmitEditing={() => void submit()}
                returnKeyType="go"
              />
              {notice ? <Text style={styles.successNotice}>{notice}</Text> : null}
              <ActionButton label="Sign in" busy={busy} onPress={() => void submit()} />
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setActivationMode(true);
                  setOtpRequested(false);
                  setError(null);
                  setNotice(null);
                }}
              >
                <Text style={styles.linkText}>Member? Set up access with WhatsApp OTP</Text>
              </Pressable>
            </>
          )}
          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        </View>
        <Text style={styles.loginFootnote}>Secure access · Sessions expire after 24 hours</Text>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function LoanListScreen() {
  const { user, logout, expireSession } = useAuth();
  const [applications, setApplications] = useState<AgentApplicationSummary[]>([]);
  const [pagination, setPagination] = useState<AgentApplicationPage["pagination"] | null>(null);
  const [status, setStatus] = useState<ApplicationStatus | undefined>();
  const [searchText, setSearchText] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadPage = useCallback(async (page: number, append = false) => {
    if (page === 1) setLoading(true);
    else setLoadingMore(true);
    setError(null);
    try {
      const result = await loanAgentApi.listApplications({
        page,
        limit: 20,
        search,
        status,
      });
      setApplications((current) => append ? [...current, ...result.data] : result.data);
      setPagination(result.pagination);
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) {
        expireSession();
        router.replace("/");
      } else {
        setError(reason instanceof Error ? reason.message : "Could not load applications.");
      }
    } finally {
      setLoading(false);
      setLoadingMore(false);
      setRefreshing(false);
    }
  }, [search, status, expireSession]);

  useFocusEffect(useCallback(() => {
    void loadPage(1);
  }, [loadPage]));

  const refresh = () => {
    setRefreshing(true);
    void loadPage(1);
  };

  const handleLogout = async () => {
    setError(null);
    try {
      await logout();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not log out.");
    }
  };

  const renderItem = useCallback(
    ({ item }: { item: AgentApplicationSummary }) => <ApplicationCard item={item} />,
    [],
  );

  if (loading && applications.length === 0) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}><ActivityIndicator size="large" color={colors.primary} /></View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <FlatList
        data={applications}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} />}
        ListHeaderComponent={
          <View>
            <View style={styles.header}>
              <View>
                <Text style={styles.eyebrow}>AGENT WORKSPACE</Text>
                <Text style={styles.pageTitle}>Loan applications</Text>
                <Text style={styles.pageSubtitle}>Hello, {user?.name?.split(" ")[0] ?? "Agent"}</Text>
              </View>
              <Pressable accessibilityRole="button" onPress={() => void handleLogout()} style={styles.logoutButton}>
                <Text style={styles.logoutText}>Log out</Text>
              </Pressable>
            </View>

            <View style={styles.statCard}>
              <View style={styles.statIcon}><Text style={styles.statIconText}>↗</Text></View>
              <View style={styles.statTextWrap}>
                <Text style={styles.statLabel}>APPLICATIONS</Text>
                <Text style={styles.statValue}>{pagination?.total ?? applications.length}</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statTextWrap}>
                <Text style={styles.statLabel}>TO DISBURSE</Text>
                <Text style={styles.statValue}>
                  {applications.filter((item) => item.status === "Pending Disbursement").length}
                </Text>
              </View>
            </View>

            <View style={styles.searchRow}>
              <TextInput
                accessibilityLabel="Search loan applications"
                placeholder="Search member, branch or loan ID"
                placeholderTextColor={colors.muted}
                style={styles.searchInput}
                value={searchText}
                onChangeText={setSearchText}
                onSubmitEditing={() => setSearch(searchText.trim())}
                returnKeyType="search"
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Search"
                onPress={() => setSearch(searchText.trim())}
                style={styles.searchButton}
              >
                <Text style={styles.searchButtonText}>⌕</Text>
              </Pressable>
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
              {filters.map((filter) => {
                const selected = status === filter.value;
                return (
                  <Pressable
                    key={filter.label}
                    onPress={() => setStatus(filter.value)}
                    style={[styles.filterChip, selected && styles.filterChipSelected]}
                  >
                    <Text style={[styles.filterText, selected && styles.filterTextSelected]}>{filter.label}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <View style={styles.sectionHeading}>
              <Text style={styles.sectionTitle}>Recent applications</Text>
              <Text style={styles.sectionMeta}>{pagination?.total ?? 0} records</Text>
            </View>
            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          </View>
        }
        ListEmptyComponent={
          !loading ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyIcon}>⌕</Text>
              <Text style={styles.emptyTitle}>No applications found</Text>
              <Text style={styles.emptyText}>Try a different search or status filter.</Text>
            </View>
          ) : undefined
        }
        ListFooterComponent={
          pagination && pagination.page < pagination.totalPages ? (
            <View style={styles.loadMore}>
              <ActionButton
                label="Load more applications"
                variant="secondary"
                busy={loadingMore}
                onPress={() => void loadPage(pagination.page + 1, true)}
              />
            </View>
          ) : <View style={styles.bottomSpace} />
        }
      />
    </SafeAreaView>
  );
}

export default function HomeScreen() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}><ActivityIndicator size="large" color={colors.primary} /></View>
      </SafeAreaView>
    );
  }
  if (!user) return <LoginScreen />;
  return user.role === "member" ? <MemberDashboard /> : <LoanListScreen />;
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.page },
  centered: { flex: 1, alignItems: "center", justifyContent: "center" },
  loginPage: { flex: 1, justifyContent: "center", paddingHorizontal: 26 },
  brandMark: {
    width: 58, height: 58, borderRadius: 19, backgroundColor: colors.primary,
    alignItems: "center", justifyContent: "center", marginBottom: 26,
  },
  brandMarkText: { color: "#FFFFFF", fontSize: 28, fontWeight: "800" },
  eyebrow: { color: colors.primary, fontSize: 11, letterSpacing: 1.8, fontWeight: "800" },
  loginTitle: { color: colors.ink, fontSize: 34, fontWeight: "800", marginTop: 10 },
  loginSubtitle: { color: colors.muted, fontSize: 15, lineHeight: 23, marginTop: 9, maxWidth: 340 },
  form: { marginTop: 34, gap: 12 },
  inputLabel: { color: colors.ink, fontWeight: "700", fontSize: 13, marginTop: 4 },
  input: {
    minHeight: 54, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1,
    borderRadius: 14, paddingHorizontal: 16, color: colors.ink, fontSize: 15,
  },
  error: {
    color: colors.danger, backgroundColor: colors.dangerBg, borderRadius: 12,
    padding: 12, marginVertical: 8, lineHeight: 20,
  },
  loginFootnote: { textAlign: "center", color: colors.muted, fontSize: 12, marginTop: 26 },
  linkText: { color: colors.primaryDark, fontSize: 13, fontWeight: "700", textAlign: "center", paddingVertical: 8 },
  successNotice: { color: colors.success, backgroundColor: colors.successBg, borderRadius: 12, padding: 12, lineHeight: 20 },
  listContent: { paddingHorizontal: 20, paddingTop: 10 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 22 },
  pageTitle: { color: colors.ink, fontSize: 28, fontWeight: "800", marginTop: 8 },
  pageSubtitle: { color: colors.muted, marginTop: 4, fontSize: 14 },
  logoutButton: { backgroundColor: colors.surface, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 14, borderWidth: 1, borderColor: colors.border },
  logoutText: { color: colors.ink, fontWeight: "700", fontSize: 13 },
  statCard: {
    flexDirection: "row", alignItems: "center", borderRadius: 20, backgroundColor: colors.ink,
    padding: 19, marginBottom: 20,
  },
  statIcon: { width: 40, height: 40, borderRadius: 13, backgroundColor: "rgba(255,255,255,0.12)", alignItems: "center", justifyContent: "center", marginRight: 13 },
  statIconText: { color: "#FFFFFF", fontSize: 22, fontWeight: "700" },
  statTextWrap: { flex: 1 },
  statLabel: { color: "#B8C7D9", fontSize: 9, letterSpacing: 1.2, fontWeight: "700" },
  statValue: { color: "#FFFFFF", fontSize: 22, fontWeight: "800", marginTop: 3 },
  statDivider: { width: 1, height: 37, backgroundColor: "rgba(255,255,255,0.2)", marginHorizontal: 15 },
  searchRow: { flexDirection: "row", gap: 9, marginBottom: 16 },
  searchInput: { flex: 1, minHeight: 50, backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 15, color: colors.ink },
  searchButton: { width: 50, height: 50, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: colors.primary },
  searchButtonText: { fontSize: 26, lineHeight: 30, color: "#FFFFFF" },
  filters: { gap: 8, paddingBottom: 22 },
  filterChip: { paddingVertical: 9, paddingHorizontal: 14, borderRadius: 20, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  filterChipSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  filterText: { fontSize: 12, fontWeight: "700", color: colors.muted },
  filterTextSelected: { color: "#FFFFFF" },
  sectionHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: "800" },
  sectionMeta: { color: colors.muted, fontSize: 12 },
  card: { backgroundColor: colors.surface, borderRadius: 18, borderWidth: 1, borderColor: colors.border, padding: 16, marginBottom: 12 },
  cardPressed: { opacity: 0.8 },
  cardTop: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 8 },
  memberInfo: { flex: 1 },
  memberName: { color: colors.ink, fontSize: 16, fontWeight: "800" },
  memberCode: { color: colors.muted, fontSize: 12, marginTop: 5 },
  badge: { borderRadius: 10, paddingVertical: 6, paddingHorizontal: 8, maxWidth: "48%" },
  badgeText: { fontSize: 10, fontWeight: "800", textAlign: "center" },
  cardBottom: { marginTop: 17, paddingTop: 14, borderTopWidth: 1, borderColor: colors.border, flexDirection: "row", justifyContent: "space-between" },
  amount: { color: colors.ink, fontSize: 18, fontWeight: "800" },
  meta: { color: colors.muted, fontSize: 11, marginTop: 4 },
  cardRight: { alignItems: "flex-end", justifyContent: "center" },
  dateText: { color: colors.ink, fontWeight: "700", fontSize: 12 },
  emptyState: { alignItems: "center", paddingVertical: 46, paddingHorizontal: 20 },
  emptyIcon: { color: colors.primary, fontSize: 36 },
  emptyTitle: { color: colors.ink, fontSize: 17, fontWeight: "800", marginTop: 12 },
  emptyText: { color: colors.muted, fontSize: 13, marginTop: 5, textAlign: "center" },
  loadMore: { paddingVertical: 12 },
  bottomSpace: { height: 26 },
});
