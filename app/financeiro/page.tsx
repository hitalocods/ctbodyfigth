"use client";

import { useEffect, useMemo, useState } from "react";
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";
import { onAuthStateChanged, signOut } from "firebase/auth";
import {
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Filter,
  Layers,
  PieChart,
  Plus,
  Receipt,
  Search,
  Trash2,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { Button, Card, Input, Modal, StatusBadge } from "@/components/ui";
import { auth, db } from "@/lib/firebase";

type TransactionType = "expense" | "revenue";

type FinancialEntry = {
  id: string;
  type: TransactionType;
  description: string;
  amount: string;
  date: string;
  category: string;
  createdAt?: unknown;
};

type EntryForm = {
  type: TransactionType;
  description: string;
  amount: string;
  date: string;
  category: string;
};

const blankForm: EntryForm = {
  type: "expense",
  description: "",
  amount: "",
  date: "",
  category: "",
};

const expenseCategories = [
  "Aluguel",
  "Luz",
  "Água",
  "Internet",
  "Equipamentos",
  "Limpeza",
  "Manutenção",
  "Salários / Professores",
  "Marketing",
  "Outros",
];

const revenueCategories = [
  "Venda de Equipamento",
  "Diária / Avulso",
  "Matrícula / Taxa",
  "Aulas Particulares",
  "Evento / Seminário",
  "Patrocínio",
  "Outros",
];

const MONTH_NAMES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

function parseDate(value: string | undefined | null): Date | null {
  if (!value) return null;
  const str = String(value).trim();
  if (str.includes("/")) {
    const [day, month, year] = str.split("/").map(Number);
    if (!day || !month || !year) return null;
    return new Date(year, month - 1, day);
  }
  if (str.includes("-")) {
    const parts = str.split("-").map(Number);
    if (parts.length === 3) {
      const [year, month, day] = parts;
      if (!year || !month || !day) return null;
      return new Date(year, month - 1, day);
    }
  }
  return null;
}

function parseCurrency(value: string | number | undefined | null): number {
  if (typeof value === "number") return isNaN(value) ? 0 : value;
  if (!value) return 0;
  const cleaned = String(value).replace(/[^\d,.-]/g, "").replace(",", ".");
  const num = Number(cleaned);
  return isNaN(num) ? 0 : num;
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value);
}

function formatTodayBR(): string {
  const today = new Date();
  const d = String(today.getDate()).padStart(2, "0");
  const m = String(today.getMonth() + 1).padStart(2, "0");
  const y = today.getFullYear();
  return `${d}/${m}/${y}`;
}

type PeriodFilterMode = "current_month" | "previous_month" | "current_year" | "all" | "custom_month";

type StudentMonthStatus = "pago" | "vencido" | "congelado" | "nao_matriculado";

export default function FinanceiroPage() {
  const router = useRouter();
  const [students, setStudents] = useState<any[]>([]);
  const [expenses, setExpenses] = useState<FinancialEntry[]>([]);
  const [revenues, setRevenues] = useState<FinancialEntry[]>([]);

  // Period Navigation
  const now = new Date();
  const [periodMode, setPeriodMode] = useState<PeriodFilterMode>("current_month");
  const [selectedYear, setSelectedYear] = useState<number>(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number>(now.getMonth() + 1); // 1-indexed

  // UI States
  const [activeTab, setActiveTab] = useState<"all" | "revenues" | "expenses" | "students" | "categories" | "modalities">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<FinancialEntry | null>(null);
  const [form, setForm] = useState<EntryForm>(blankForm);

  async function loadStudents() {
    try {
      const snapshot = await getDocs(collection(db, "students"));
      const items = snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
      setStudents(items);
    } catch {
      setStudents([]);
    }
  }

  async function loadExpenses() {
    try {
      const snapshot = await getDocs(collection(db, "expenses"));
      const items: FinancialEntry[] = snapshot.docs.map((item) => {
        const data = item.data() as Partial<FinancialEntry>;
        return {
          id: data.id ?? item.id,
          type: "expense",
          description: data.description ?? "",
          amount: data.amount ?? "0",
          date: data.date ?? "",
          category: data.category ?? "Outros",
          createdAt: data.createdAt,
        };
      });
      setExpenses(items);
    } catch {
      setExpenses([]);
    }
  }

  async function loadRevenues() {
    try {
      const snapshot = await getDocs(collection(db, "revenues"));
      const items: FinancialEntry[] = snapshot.docs.map((item) => {
        const data = item.data() as Partial<FinancialEntry>;
        return {
          id: data.id ?? item.id,
          type: "revenue",
          description: data.description ?? "",
          amount: data.amount ?? "0",
          date: data.date ?? "",
          category: data.category ?? "Outros",
          createdAt: data.createdAt,
        };
      });
      setRevenues(items);
    } catch {
      setRevenues([]);
    }
  }

  useEffect(() => {
    return onAuthStateChanged(auth, (user) => {
      if (!user) {
        router.replace("/login");
        return;
      }
      loadStudents();
      loadExpenses();
      loadRevenues();
    });
  }, [router]);

  // Navigate Months
  function handlePrevMonth() {
    if (periodMode !== "custom_month") {
      setPeriodMode("custom_month");
    }
    if (selectedMonth === 1) {
      setSelectedMonth(12);
      setSelectedYear((y) => y - 1);
    } else {
      setSelectedMonth((m) => m - 1);
    }
  }

  function handleNextMonth() {
    if (periodMode !== "custom_month") {
      setPeriodMode("custom_month");
    }
    if (selectedMonth === 12) {
      setSelectedMonth(1);
      setSelectedYear((y) => y + 1);
    } else {
      setSelectedMonth((m) => m + 1);
    }
  }

  function setPresetPeriod(mode: PeriodFilterMode) {
    setPeriodMode(mode);
    const currentDate = new Date();
    if (mode === "current_month") {
      setSelectedYear(currentDate.getFullYear());
      setSelectedMonth(currentDate.getMonth() + 1);
    } else if (mode === "previous_month") {
      const prevDate = new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1);
      setSelectedYear(prevDate.getFullYear());
      setSelectedMonth(prevDate.getMonth() + 1);
    } else if (mode === "current_year") {
      setSelectedYear(currentDate.getFullYear());
    }
  }

  // Filter entry by selected period
  function isDateInSelectedPeriod(dateStr: string): boolean {
    if (periodMode === "all") return true;
    const date = parseDate(dateStr);
    if (!date) return false;

    if (periodMode === "current_year") {
      return date.getFullYear() === selectedYear;
    }

    // Single Month Filter (current_month, previous_month, custom_month)
    return date.getFullYear() === selectedYear && date.getMonth() + 1 === selectedMonth;
  }

  // Helper to calculate a single student's status & amounts for a specific Month/Year
  function getStudentMonthData(student: any, year: number, month: number) {
    const fee = parseCurrency(student.monthlyFee || "0");
    const enrollDate = parseDate(student.enrollmentDate);
    const dueDate = parseDate(student.nextDueDate);
    const targetMonthVal = year * 12 + (month - 1);

    // Check if enrolled by this month
    if (enrollDate) {
      const enrollMonthVal = enrollDate.getFullYear() * 12 + enrollDate.getMonth();
      if (targetMonthVal < enrollMonthVal) {
        return { status: "nao_matriculado" as StudentMonthStatus, paid: 0, overdue: 0, expected: 0 };
      }
    }

    if (student.status === "congelado") {
      return { status: "congelado" as StudentMonthStatus, paid: 0, overdue: 0, expected: 0 };
    }

    const dueMonthVal = dueDate ? dueDate.getFullYear() * 12 + dueDate.getMonth() : targetMonthVal;
    const currentMonthVal = now.getFullYear() * 12 + now.getMonth();

    if (targetMonthVal < dueMonthVal) {
      // Month prior to current next due date -> paid
      return { status: "pago" as StudentMonthStatus, paid: fee, overdue: 0, expected: fee };
    } else if (targetMonthVal === dueMonthVal) {
      if (dueDate && dueDate < new Date(now.getFullYear(), now.getMonth(), now.getDate())) {
        // Due date is in past -> overdue
        return { status: "vencido" as StudentMonthStatus, paid: 0, overdue: fee, expected: fee };
      } else {
        // Active in current / upcoming due date
        return { status: "pago" as StudentMonthStatus, paid: fee, overdue: 0, expected: fee };
      }
    } else {
      // Month after due date
      if (targetMonthVal <= currentMonthVal) {
        return { status: "vencido" as StudentMonthStatus, paid: 0, overdue: fee, expected: fee };
      } else {
        // Future projection
        return { status: "pago" as StudentMonthStatus, paid: fee, overdue: 0, expected: fee };
      }
    }
  }

  // Calculate Student Metrics strictly respecting the selected Period (Month, Year, or All)
  const studentMetrics = useMemo(() => {
    let paidMonthlyFees = 0;
    let overdueFees = 0;
    let expectedMonthlyFees = 0;
    let activeStudentsCount = 0;
    let overdueStudentsCount = 0;
    const modalityBreakdown: Record<string, { total: number; count: number }> = {};
    const studentsMonthDetails: Array<{
      id: string;
      name: string;
      modality: string;
      monthlyFee: number;
      status: StudentMonthStatus;
      dueDateStr: string;
      enrollmentDateStr: string;
    }> = [];

    if (periodMode === "current_year") {
      // Sum across all 12 months for the selected year
      const maxMonth = selectedYear === now.getFullYear() ? now.getMonth() + 1 : 12;
      for (let m = 1; m <= maxMonth; m++) {
        students.forEach((student) => {
          const res = getStudentMonthData(student, selectedYear, m);
          if (res.status !== "nao_matriculado" && res.status !== "congelado") {
            paidMonthlyFees += res.paid;
            overdueFees += res.overdue;
            expectedMonthlyFees += res.expected;
            const modality = student.modality?.trim() || "Outros";
            if (!modalityBreakdown[modality]) {
              modalityBreakdown[modality] = { total: 0, count: 0 };
            }
            modalityBreakdown[modality].total += res.paid;
          }
        });
      }
      activeStudentsCount = students.filter((s) => s.status === "ativo").length;
      overdueStudentsCount = students.filter((s) => s.status === "vencido").length;
    } else if (periodMode === "all") {
      // Sum all history across all students
      students.forEach((student) => {
        const fee = parseCurrency(student.monthlyFee || "0");
        const enrollDate = parseDate(student.enrollmentDate) || now;
        const monthsCount = Math.max(
          1,
          (now.getFullYear() - enrollDate.getFullYear()) * 12 +
            (now.getMonth() - enrollDate.getMonth()) +
            1
        );
        paidMonthlyFees += fee * monthsCount;
        expectedMonthlyFees += fee * monthsCount;
        if (student.status === "vencido") {
          overdueFees += fee;
        }
        const modality = student.modality?.trim() || "Outros";
        if (!modalityBreakdown[modality]) {
          modalityBreakdown[modality] = { total: 0, count: 0 };
        }
        modalityBreakdown[modality].total += fee * monthsCount;
        modalityBreakdown[modality].count += 1;
      });
      activeStudentsCount = students.filter((s) => s.status === "ativo").length;
      overdueStudentsCount = students.filter((s) => s.status === "vencido").length;
    } else {
      // Single Month Calculation (current_month, previous_month, custom_month)
      students.forEach((student) => {
        const fee = parseCurrency(student.monthlyFee || "0");
        const res = getStudentMonthData(student, selectedYear, selectedMonth);
        const modality = student.modality?.trim() || "Outros";

        if (!modalityBreakdown[modality]) {
          modalityBreakdown[modality] = { total: 0, count: 0 };
        }

        if (res.status === "pago") {
          paidMonthlyFees += res.paid;
          expectedMonthlyFees += res.expected;
          activeStudentsCount += 1;
          modalityBreakdown[modality].total += res.paid;
          modalityBreakdown[modality].count += 1;
        } else if (res.status === "vencido") {
          overdueFees += res.overdue;
          expectedMonthlyFees += res.expected;
          overdueStudentsCount += 1;
        }

        studentsMonthDetails.push({
          id: student.id,
          name: student.name || "Aluno sem nome",
          modality,
          monthlyFee: fee,
          status: res.status,
          dueDateStr: student.nextDueDate || "",
          enrollmentDateStr: student.enrollmentDate || "",
        });
      });
    }

    const averageTicket = activeStudentsCount > 0 ? paidMonthlyFees / activeStudentsCount : 0;
    const totalPotential = paidMonthlyFees + overdueFees;
    const defaultRate = totalPotential > 0 ? (overdueFees / totalPotential) * 100 : 0;

    return {
      paidMonthlyFees,
      overdueFees,
      expectedMonthlyFees,
      activeStudentsCount,
      overdueStudentsCount,
      averageTicket,
      defaultRate,
      modalityBreakdown,
      studentsMonthDetails,
    };
  }, [students, periodMode, selectedYear, selectedMonth]);

  // Filtered Expenses for the period
  const filteredExpenses = useMemo(() => {
    return expenses.filter((item) => isDateInSelectedPeriod(item.date));
  }, [expenses, periodMode, selectedYear, selectedMonth]);

  // Filtered Extra Revenues for the period
  const filteredRevenues = useMemo(() => {
    return revenues.filter((item) => isDateInSelectedPeriod(item.date));
  }, [revenues, periodMode, selectedYear, selectedMonth]);

  // Totals for the period
  const totalPeriodExpenses = useMemo(() => {
    return filteredExpenses.reduce((acc, curr) => acc + parseCurrency(curr.amount), 0);
  }, [filteredExpenses]);

  const totalPeriodExtraRevenues = useMemo(() => {
    return filteredRevenues.reduce((acc, curr) => acc + parseCurrency(curr.amount), 0);
  }, [filteredRevenues]);

  // Total Realized Gross Revenue = Paid Monthly Fees + Extra Revenues
  const totalGrossRevenue = useMemo(() => {
    return studentMetrics.paidMonthlyFees + totalPeriodExtraRevenues;
  }, [studentMetrics.paidMonthlyFees, totalPeriodExtraRevenues]);

  // Total Expected Revenue = Expected Monthly Fees + Extra Revenues
  const totalExpectedRevenue = useMemo(() => {
    return studentMetrics.expectedMonthlyFees + totalPeriodExtraRevenues;
  }, [studentMetrics.expectedMonthlyFees, totalPeriodExtraRevenues]);

  // Net Income = Realized Gross Revenue - Expenses
  const netIncome = useMemo(() => {
    return totalGrossRevenue - totalPeriodExpenses;
  }, [totalGrossRevenue, totalPeriodExpenses]);

  // Combined and filtered transactions list
  const combinedTransactions = useMemo(() => {
    const list: FinancialEntry[] = [...filteredRevenues, ...filteredExpenses];

    return list
      .filter((item) => {
        if (activeTab === "revenues" && item.type !== "revenue") return false;
        if (activeTab === "expenses" && item.type !== "expense") return false;
        if (categoryFilter !== "all" && item.category !== categoryFilter) return false;

        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const matchesDesc = item.description.toLowerCase().includes(q);
          const matchesCat = item.category.toLowerCase().includes(q);
          const matchesAmount = item.amount.includes(q);
          return matchesDesc || matchesCat || matchesAmount;
        }

        return true;
      })
      .sort((a, b) => {
        const dateA = parseDate(a.date)?.getTime() || 0;
        const dateB = parseDate(b.date)?.getTime() || 0;
        return dateB - dateA;
      });
  }, [filteredRevenues, filteredExpenses, activeTab, categoryFilter, searchQuery]);

  // Category breakdown for expenses
  const expenseCategoryBreakdown = useMemo(() => {
    const map: Record<string, number> = {};
    filteredExpenses.forEach((item) => {
      const cat = item.category || "Outros";
      const val = parseCurrency(item.amount);
      map[cat] = (map[cat] || 0) + val;
    });

    const entries = Object.entries(map).sort((a, b) => b[1] - a[1]);
    return entries.map(([category, amount]) => ({
      category,
      amount,
      percentage: totalPeriodExpenses > 0 ? (amount / totalPeriodExpenses) * 100 : 0,
    }));
  }, [filteredExpenses, totalPeriodExpenses]);

  // Categories for current filter dropdown
  const currentCategoryOptions = useMemo(() => {
    const cats = new Set<string>();
    if (activeTab === "expenses" || activeTab === "all") {
      expenseCategories.forEach((c) => cats.add(c));
    }
    if (activeTab === "revenues" || activeTab === "all") {
      revenueCategories.forEach((c) => cats.add(c));
    }
    return Array.from(cats);
  }, [activeTab]);

  // Creation Handler
  function openCreateModal(type: TransactionType) {
    setForm({
      type,
      description: "",
      amount: "",
      date: formatTodayBR(),
      category: type === "expense" ? expenseCategories[0] : revenueCategories[0],
    });
    setIsCreateOpen(true);
  }

  async function submitCreate() {
    const id = crypto.randomUUID();
    const collectionName = form.type === "expense" ? "expenses" : "revenues";

    await setDoc(doc(db, collectionName, id), {
      id,
      description: form.description.trim(),
      amount: form.amount.trim(),
      date: form.date.trim(),
      category: form.category.trim(),
      createdAt: serverTimestamp(),
    });

    setIsCreateOpen(false);
    setForm(blankForm);

    if (form.type === "expense") {
      await loadExpenses();
    } else {
      await loadRevenues();
    }
  }

  // Deletion Handler
  async function confirmDelete() {
    if (!deleteTarget) return;
    const collectionName = deleteTarget.type === "expense" ? "expenses" : "revenues";
    await deleteDoc(doc(db, collectionName, deleteTarget.id));
    setDeleteTarget(null);

    if (deleteTarget.type === "expense") {
      await loadExpenses();
    } else {
      await loadRevenues();
    }
  }

  // Export to CSV
  function handleExportCSV() {
    const periodLabel =
      periodMode === "all"
        ? "Historico_Completo"
        : periodMode === "current_year"
        ? `Ano_${selectedYear}`
        : `${MONTH_NAMES[selectedMonth - 1]}_${selectedYear}`;

    let csvContent = "data:text/csv;charset=utf-8,\uFEFF";
    csvContent += `Relatório Financeiro CT Body Fight - ${periodLabel}\n\n`;
    csvContent += "RESUMO\n";
    csvContent += `Mensalidades Recebidas,${formatCurrency(studentMetrics.paidMonthlyFees)}\n`;
    csvContent += `Receitas Extras,${formatCurrency(totalPeriodExtraRevenues)}\n`;
    csvContent += `Receita Bruta Total,${formatCurrency(totalGrossRevenue)}\n`;
    csvContent += `Despesas Totais,${formatCurrency(totalPeriodExpenses)}\n`;
    csvContent += `Saldo Líquido,${formatCurrency(netIncome)}\n`;
    csvContent += `Inadimplência no Período,${formatCurrency(studentMetrics.overdueFees)}\n\n`;

    csvContent += "DETALHAMENTO DE MOVIMENTAÇÕES\n";
    csvContent += "Tipo,Data,Descrição,Categoria,Valor\n";

    combinedTransactions.forEach((t) => {
      const typeLabel = t.type === "revenue" ? "Receita" : "Despesa";
      const formattedAmt = `R$ ${parseCurrency(t.amount).toFixed(2).replace(".", ",")}`;
      const desc = `"${t.description.replace(/"/g, '""')}"`;
      const cat = `"${t.category.replace(/"/g, '""')}"`;
      csvContent += `${typeLabel},${t.date},${desc},${cat},${formattedAmt}\n`;
    });

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Financeiro_CT_BodyFight_${periodLabel}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  async function handleLogout() {
    await signOut(auth);
    router.replace("/login");
  }

  const isFormValid = Boolean(
    form.description.trim() && form.amount.trim() && form.date.trim() && form.category.trim(),
  );

  const displayPeriodTitle = useMemo(() => {
    if (periodMode === "all") return "Todo o Histórico";
    if (periodMode === "current_year") return `Ano de ${selectedYear}`;
    return `${MONTH_NAMES[selectedMonth - 1]} de ${selectedYear}`;
  }, [periodMode, selectedMonth, selectedYear]);

  return (
    <main className="min-h-[100dvh] px-4 py-4 sm:px-6 lg:px-8">
      <div className="mx-auto flex min-h-[calc(100dvh-2rem)] w-full max-w-6xl flex-col">
        {/* Header */}
        <header className="flex flex-col items-start justify-between gap-3 border-b border-gold-200/10 py-4 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium tracking-[0.3em] text-gold-200/90 sm:text-xs sm:tracking-[0.4em]">
              CT BODY FIGHT
            </p>
            <h1 className="mt-1 text-lg font-semibold text-white sm:mt-2 sm:text-2xl">
              Gestão Financeira
            </h1>
          </div>
          <div className="flex w-full items-center gap-2 sm:w-auto">
            <Button
              variant="secondary"
              size="sm"
              onClick={handleExportCSV}
              className="!h-8 !px-3 !py-1 !text-xs"
              title="Exportar dados para Excel/CSV"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Exportar</span>
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => router.replace("/alunos")}
              className="!h-8 !px-3 !py-1 !text-xs flex-1 sm:flex-none"
            >
              Alunos
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={handleLogout}
              className="!h-8 !px-3 !py-1 !text-xs flex-1 sm:flex-none"
            >
              Sair
            </Button>
          </div>
        </header>

        {/* Period Selector & Quick Filters */}
        <section className="mt-5 flex flex-col gap-3 rounded-2xl border border-white/10 bg-black/40 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrevMonth}
              type="button"
              className="rounded-full border border-white/10 bg-white/5 p-1.5 text-white/80 transition hover:bg-white/15 hover:text-white"
              title="Mês anterior"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-[170px] text-center text-base font-semibold text-gold-200 sm:text-lg">
              {displayPeriodTitle}
            </span>
            <button
              onClick={handleNextMonth}
              type="button"
              className="rounded-full border border-white/10 bg-white/5 p-1.5 text-white/80 transition hover:bg-white/15 hover:text-white"
              title="Próximo mês"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPresetPeriod("current_month")}
              className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                periodMode === "current_month"
                  ? "border border-gold-300/40 bg-gold-300/15 text-gold-100 shadow-sm"
                  : "border border-white/10 bg-white/5 text-white/70 hover:bg-white/10 hover:text-white"
              }`}
            >
              Este Mês
            </button>
            <button
              type="button"
              onClick={() => setPresetPeriod("previous_month")}
              className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                periodMode === "previous_month"
                  ? "border border-gold-300/40 bg-gold-300/15 text-gold-100 shadow-sm"
                  : "border border-white/10 bg-white/5 text-white/70 hover:bg-white/10 hover:text-white"
              }`}
            >
              Mês Passado
            </button>
            <button
              type="button"
              onClick={() => setPresetPeriod("current_year")}
              className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                periodMode === "current_year"
                  ? "border border-gold-300/40 bg-gold-300/15 text-gold-100 shadow-sm"
                  : "border border-white/10 bg-white/5 text-white/70 hover:bg-white/10 hover:text-white"
              }`}
            >
              Ano ({now.getFullYear()})
            </button>
            <button
              type="button"
              onClick={() => setPresetPeriod("all")}
              className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                periodMode === "all"
                  ? "border border-gold-300/40 bg-gold-300/15 text-gold-100 shadow-sm"
                  : "border border-white/10 bg-white/5 text-white/70 hover:bg-white/10 hover:text-white"
              }`}
            >
              Tudo
            </button>
          </div>
        </section>

        {/* Primary KPI Cards */}
        <section className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {/* Gross Revenue */}
          <Card statusColor="active" className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-white/60">
                Receita Realizada
              </span>
              <TrendingUp className="h-4 w-4 text-status-active" />
            </div>
            <p className="mt-2 text-2xl font-bold text-white">
              {formatCurrency(totalGrossRevenue)}
            </p>
            <div className="mt-2 flex items-center justify-between border-t border-white/10 pt-2 text-[11px] text-white/60">
              <span>Mensalidades: {formatCurrency(studentMetrics.paidMonthlyFees)}</span>
              {totalPeriodExtraRevenues > 0 && (
                <span className="text-gold-200">+{formatCurrency(totalPeriodExtraRevenues)}</span>
              )}
            </div>
          </Card>

          {/* Expenses */}
          <Card statusColor="expired" className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-white/60">
                Despesas
              </span>
              <TrendingDown className="h-4 w-4 text-status-expired" />
            </div>
            <p className="mt-2 text-2xl font-bold text-white">
              {formatCurrency(totalPeriodExpenses)}
            </p>
            <div className="mt-2 flex items-center justify-between border-t border-white/10 pt-2 text-[11px] text-white/60">
              <span>{filteredExpenses.length} lançamentos</span>
              <span>Saídas no período</span>
            </div>
          </Card>

          {/* Net Income */}
          <Card statusColor={netIncome >= 0 ? "active" : "expired"} className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-white/60">
                Lucro Líquido
              </span>
              <Wallet className="h-4 w-4 text-gold-300" />
            </div>
            <p
              className={`mt-2 text-2xl font-bold ${
                netIncome >= 0 ? "text-emerald-400" : "text-red-400"
              }`}
            >
              {formatCurrency(netIncome)}
            </p>
            <div className="mt-2 flex items-center justify-between border-t border-white/10 pt-2 text-[11px] text-white/60">
              <span>
                Margem:{" "}
                {totalGrossRevenue > 0
                  ? `${((netIncome / totalGrossRevenue) * 100).toFixed(1)}%`
                  : "0%"}
              </span>
              <span>{netIncome >= 0 ? "Superávit" : "Déficit"}</span>
            </div>
          </Card>

          {/* Delinquency / Pending */}
          <Card statusColor={studentMetrics.overdueFees > 0 ? "warning" : "active"} className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-white/60">
                Inadimplência / Atraso
              </span>
              <Users className="h-4 w-4 text-amber-400" />
            </div>
            <p className="mt-2 text-2xl font-bold text-white">
              {formatCurrency(studentMetrics.overdueFees)}
            </p>
            <div className="mt-2 flex items-center justify-between border-t border-white/10 pt-2 text-[11px] text-white/60">
              <span>{studentMetrics.overdueStudentsCount} pendentes</span>
              <span className="text-amber-300">
                {studentMetrics.defaultRate.toFixed(1)}% taxa
              </span>
            </div>
          </Card>
        </section>

        {/* Secondary Metric Badges */}
        <section className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2 text-xs">
            <span className="text-white/50">Alunos no Mês: </span>
            <span className="font-semibold text-white">{studentMetrics.activeStudentsCount}</span>
          </div>
          <div className="rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2 text-xs">
            <span className="text-white/50">Ticket Médio: </span>
            <span className="font-semibold text-white">
              {formatCurrency(studentMetrics.averageTicket)}
            </span>
          </div>
          <div className="rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2 text-xs">
            <span className="text-white/50">Receita Prevista: </span>
            <span className="font-semibold text-gold-200">
              {formatCurrency(totalExpectedRevenue)}
            </span>
          </div>
          <div className="rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2 text-xs">
            <span className="text-white/50">Receitas Extras: </span>
            <span className="font-semibold text-emerald-400">
              {formatCurrency(totalPeriodExtraRevenues)}
            </span>
          </div>
        </section>

        {/* Action Buttons & Tabs Header */}
        <section className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {/* Navigation Tabs */}
          <div className="flex flex-wrap gap-1.5 border-b border-white/10 pb-2 sm:border-b-0 sm:pb-0">
            <button
              onClick={() => {
                setActiveTab("all");
                setCategoryFilter("all");
              }}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                activeTab === "all"
                  ? "bg-gold-300/20 text-gold-200 shadow-sm"
                  : "text-white/65 hover:bg-white/5 hover:text-white"
              }`}
            >
              Movimentações ({combinedTransactions.length})
            </button>
            <button
              onClick={() => {
                setActiveTab("expenses");
                setCategoryFilter("all");
              }}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                activeTab === "expenses"
                  ? "bg-red-500/20 text-red-300 shadow-sm"
                  : "text-white/65 hover:bg-white/5 hover:text-white"
              }`}
            >
              Saídas / Despesas ({filteredExpenses.length})
            </button>
            <button
              onClick={() => {
                setActiveTab("revenues");
                setCategoryFilter("all");
              }}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                activeTab === "revenues"
                  ? "bg-emerald-500/20 text-emerald-300 shadow-sm"
                  : "text-white/65 hover:bg-white/5 hover:text-white"
              }`}
            >
              Entradas Extras ({filteredRevenues.length})
            </button>
            {periodMode !== "current_year" && periodMode !== "all" && (
              <button
                onClick={() => setActiveTab("students")}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  activeTab === "students"
                    ? "bg-gold-300/20 text-gold-200 shadow-sm"
                    : "text-white/65 hover:bg-white/5 hover:text-white"
                }`}
              >
                Mensalidades ({studentMetrics.studentsMonthDetails.filter((s) => s.status !== "nao_matriculado").length})
              </button>
            )}
            <button
              onClick={() => setActiveTab("categories")}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                activeTab === "categories"
                  ? "bg-gold-300/20 text-gold-200 shadow-sm"
                  : "text-white/65 hover:bg-white/5 hover:text-white"
              }`}
            >
              Por Categoria
            </button>
            <button
              onClick={() => setActiveTab("modalities")}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                activeTab === "modalities"
                  ? "bg-gold-300/20 text-gold-200 shadow-sm"
                  : "text-white/65 hover:bg-white/5 hover:text-white"
              }`}
            >
              Modalidades
            </button>
          </div>

          {/* Create Buttons */}
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => openCreateModal("revenue")}
              className="!h-8 !px-3 !py-1 !text-xs border-emerald-400/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 flex-1 sm:flex-none"
            >
              <Plus className="h-3.5 w-3.5 text-emerald-400" />
              Nova Receita
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => openCreateModal("expense")}
              className="!h-8 !px-3 !py-1 !text-xs flex-1 sm:flex-none"
            >
              <Plus className="h-3.5 w-3.5" />
              Nova Despesa
            </Button>
          </div>
        </section>

        {/* Tab 1: Transactions View (All / Expenses / Revenues) */}
        {(activeTab === "all" || activeTab === "expenses" || activeTab === "revenues") && (
          <section className="mt-4">
            {/* Search & Filter Bar */}
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" />
                <input
                  type="text"
                  placeholder="Buscar por descrição, categoria ou valor..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full rounded-2xl border border-white/10 bg-black/40 py-2 pl-9 pr-4 text-sm text-white placeholder-white/40 outline-none focus:border-gold-200/30"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-white/40 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <Filter className="h-4 w-4 text-white/40" />
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="rounded-2xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white outline-none focus:border-gold-200/30"
                >
                  <option value="all">Todas Categorias</option>
                  {currentCategoryOptions.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* List */}
            {combinedTransactions.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 py-12 text-center">
                <Receipt className="h-10 w-10 text-white/20" />
                <p className="mt-2 text-sm font-medium text-white/60">
                  Nenhum lançamento avulso encontrado para este período.
                </p>
                <div className="mt-4 flex gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => openCreateModal("expense")}
                    className="!text-xs"
                  >
                    Lançar Despesa
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => openCreateModal("revenue")}
                    className="!text-xs text-emerald-400"
                  >
                    Lançar Receita
                  </Button>
                </div>
              </div>
            ) : (
              <div className="grid gap-3 pb-[calc(7rem+env(safe-area-inset-bottom))] sm:grid-cols-2 lg:grid-cols-3">
                {combinedTransactions.map((item) => {
                  const isRevenue = item.type === "revenue";
                  return (
                    <Card
                      key={`${item.type}-${item.id}`}
                      statusColor={isRevenue ? "active" : "expired"}
                      className="flex flex-col justify-between gap-3 p-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            {isRevenue ? (
                              <ArrowUpRight className="h-4 w-4 shrink-0 text-emerald-400" />
                            ) : (
                              <ArrowDownRight className="h-4 w-4 shrink-0 text-red-400" />
                            )}
                            <p className="truncate text-base font-semibold text-white">
                              {item.description}
                            </p>
                          </div>
                          <p className="mt-1 text-xs text-white/55">{item.category}</p>
                        </div>
                        <p
                          className={`shrink-0 text-lg font-bold ${
                            isRevenue ? "text-emerald-400" : "text-status-expired"
                          }`}
                        >
                          {isRevenue ? "+" : "-"}
                          {formatCurrency(parseCurrency(item.amount))}
                        </p>
                      </div>

                      <div className="flex items-center justify-between border-t border-white/10 pt-2">
                        <span className="text-xs text-white/55">{item.date}</span>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setDeleteTarget(item)}
                          className="!h-7 !px-2 !text-xs text-white/60 hover:text-red-400"
                          title="Excluir lançamento"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Tab: Students Monthly Fees Breakdown */}
        {activeTab === "students" && (
          <section className="mt-4 pb-20">
            <Card className="p-5">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-semibold text-white">
                    Mensalidades em {displayPeriodTitle}
                  </h3>
                  <p className="mt-1 text-xs text-white/55">
                    Visão dos alunos matriculados e status de pagamento neste mês.
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-white/60">Total Recebido no Mês</p>
                  <p className="text-lg font-bold text-emerald-400">
                    {formatCurrency(studentMetrics.paidMonthlyFees)}
                  </p>
                </div>
              </div>

              <div className="mt-4 divide-y divide-white/10">
                {studentMetrics.studentsMonthDetails
                  .filter((s) => s.status !== "nao_matriculado")
                  .map((student) => {
                    const isPaid = student.status === "pago";
                    const isOverdue = student.status === "vencido";
                    return (
                      <div
                        key={student.id}
                        className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-white">
                              {student.name}
                            </span>
                            <span className="text-xs text-white/50">({student.modality})</span>
                          </div>
                          <p className="mt-0.5 text-xs text-white/50">
                            Vencimento: {student.dueDateStr || "Não informado"}
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-sm font-bold text-white">
                            {formatCurrency(student.monthlyFee)}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              isPaid
                                ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                                : isOverdue
                                ? "bg-red-500/15 text-red-300 border border-red-500/30"
                                : "bg-blue-500/15 text-blue-300 border border-blue-500/30"
                            }`}
                          >
                            {isPaid && <CheckCircle2 className="h-3 w-3" />}
                            {isOverdue && <Clock className="h-3 w-3" />}
                            {isPaid ? "Pago" : isOverdue ? "Pendente / Atrasado" : "Congelado"}
                          </span>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </Card>
          </section>
        )}

        {/* Tab 2: Category Breakdown */}
        {activeTab === "categories" && (
          <section className="mt-4 grid gap-4 pb-20 lg:grid-cols-2">
            <Card className="p-5">
              <div className="flex items-center gap-2">
                <PieChart className="h-5 w-5 text-gold-300" />
                <h3 className="text-base font-semibold text-white">
                  Distribuição de Despesas por Categoria
                </h3>
              </div>
              <p className="mt-1 text-xs text-white/55">
                Total de saídas no período: {formatCurrency(totalPeriodExpenses)}
              </p>

              {expenseCategoryBreakdown.length === 0 ? (
                <p className="mt-6 text-center text-xs text-white/40">
                  Nenhuma despesa registrada neste período.
                </p>
              ) : (
                <div className="mt-5 space-y-4">
                  {expenseCategoryBreakdown.map((item) => (
                    <div key={item.category} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-white">{item.category}</span>
                        <div className="flex items-center gap-2">
                          <span className="text-white/60">{formatCurrency(item.amount)}</span>
                          <span className="font-semibold text-gold-300">
                            {item.percentage.toFixed(1)}%
                          </span>
                        </div>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-red-600 to-amber-500 transition-all duration-500"
                          style={{ width: `${Math.min(100, item.percentage)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card className="p-5">
              <div className="flex items-center gap-2">
                <Layers className="h-5 w-5 text-emerald-400" />
                <h3 className="text-base font-semibold text-white">Composição da Receita</h3>
              </div>
              <p className="mt-1 text-xs text-white/55">
                Total bruto no período: {formatCurrency(totalGrossRevenue)}
              </p>

              <div className="mt-5 space-y-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-white">Mensalidades Recebidas</span>
                    <div className="flex items-center gap-2">
                      <span className="text-white/60">
                        {formatCurrency(studentMetrics.paidMonthlyFees)}
                      </span>
                      <span className="font-semibold text-emerald-400">
                        {totalGrossRevenue > 0
                          ? `${((studentMetrics.paidMonthlyFees / totalGrossRevenue) * 100).toFixed(
                              1
                            )}%`
                          : "0%"}
                      </span>
                    </div>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                      style={{
                        width: `${
                          totalGrossRevenue > 0
                            ? (studentMetrics.paidMonthlyFees / totalGrossRevenue) * 100
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-white">Receitas Extras & Vendas</span>
                    <div className="flex items-center gap-2">
                      <span className="text-white/60">
                        {formatCurrency(totalPeriodExtraRevenues)}
                      </span>
                      <span className="font-semibold text-gold-300">
                        {totalGrossRevenue > 0
                          ? `${((totalPeriodExtraRevenues / totalGrossRevenue) * 100).toFixed(1)}%`
                          : "0%"}
                      </span>
                    </div>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-gold-400 transition-all duration-500"
                      style={{
                        width: `${
                          totalGrossRevenue > 0
                            ? (totalPeriodExtraRevenues / totalGrossRevenue) * 100
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                </div>
              </div>
            </Card>
          </section>
        )}

        {/* Tab 3: Modalities Breakdown */}
        {activeTab === "modalities" && (
          <section className="mt-4 pb-20">
            <Card className="p-5">
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 text-gold-300" />
                <h3 className="text-base font-semibold text-white">
                  Receita por Modalidade em {displayPeriodTitle}
                </h3>
              </div>
              <p className="mt-1 text-xs text-white/55">
                Valores gerados por cada modalidade neste período.
              </p>

              <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {Object.entries(studentMetrics.modalityBreakdown).map(([modality, data]) => {
                  const share =
                    studentMetrics.paidMonthlyFees > 0
                      ? (data.total / studentMetrics.paidMonthlyFees) * 100
                      : 0;
                  return (
                    <div
                      key={modality}
                      className="flex flex-col justify-between rounded-xl border border-white/10 bg-white/[0.02] p-4"
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <h4 className="text-sm font-semibold text-white">{modality}</h4>
                          <span className="rounded-full border border-gold-300/30 bg-gold-300/10 px-2 py-0.5 text-[10px] font-bold text-gold-200">
                            {data.count} alunos
                          </span>
                        </div>
                        <p className="mt-2 text-xl font-bold text-emerald-400">
                          {formatCurrency(data.total)}
                        </p>
                      </div>
                      <div className="mt-3">
                        <div className="flex justify-between text-[11px] text-white/50">
                          <span>Participação</span>
                          <span>{share.toFixed(1)}%</span>
                        </div>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                          <div
                            className="h-full rounded-full bg-gold-400"
                            style={{ width: `${share}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          </section>
        )}
      </div>

      {/* Create Modal (Expense or Revenue) */}
      <Modal
        open={isCreateOpen}
        title={form.type === "expense" ? "Nova Despesa" : "Nova Receita"}
        description={
          form.type === "expense"
            ? "Cadastre um custo ou saída operacional."
            : "Cadastre uma entrada ou venda extra."
        }
        onClose={() => setIsCreateOpen(false)}
      >
        <div className="grid gap-4">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() =>
                setForm((c) => ({
                  ...c,
                  type: "expense",
                  category: expenseCategories[0],
                }))
              }
              className={`flex-1 rounded-xl py-2 text-xs font-semibold transition ${
                form.type === "expense"
                  ? "bg-red-500/20 border border-red-500/40 text-red-300"
                  : "bg-white/5 border border-white/10 text-white/60 hover:text-white"
              }`}
            >
              Despesa (Saída)
            </button>
            <button
              type="button"
              onClick={() =>
                setForm((c) => ({
                  ...c,
                  type: "revenue",
                  category: revenueCategories[0],
                }))
              }
              className={`flex-1 rounded-xl py-2 text-xs font-semibold transition ${
                form.type === "revenue"
                  ? "bg-emerald-500/20 border border-emerald-500/40 text-emerald-300"
                  : "bg-white/5 border border-white/10 text-white/60 hover:text-white"
              }`}
            >
              Receita (Entrada)
            </button>
          </div>

          <Input
            label="Descrição"
            placeholder={
              form.type === "expense" ? "Ex: Conta de Luz / Aluguel" : "Ex: Venda Par de Luvas 14oz"
            }
            value={form.description}
            onChange={(event) =>
              setForm((current) => ({ ...current, description: event.target.value }))
            }
          />
          <Input
            label="Valor"
            placeholder="R$ 150,00"
            value={form.amount}
            onChange={(event) =>
              setForm((current) => ({ ...current, amount: event.target.value }))
            }
          />
          <Input
            label="Data (DD/MM/AAAA)"
            placeholder="18/07/2026"
            value={form.date}
            onChange={(event) =>
              setForm((current) => ({ ...current, date: event.target.value }))
            }
          />
          <div>
            <label className="mb-2 block text-sm font-medium text-white/80">Categoria</label>
            <select
              value={form.category}
              onChange={(event) =>
                setForm((current) => ({ ...current, category: event.target.value }))
              }
              className="w-full rounded-2xl border border-white/10 bg-black/40 px-4 py-3 text-sm text-white outline-none focus:border-gold-200/30"
            >
              {(form.type === "expense" ? expenseCategories : revenueCategories).map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-3 pt-2 sm:flex-row">
            <Button variant="secondary" onClick={() => setIsCreateOpen(false)} className="flex-1">
              Cancelar
            </Button>
            <Button
              onClick={submitCreate}
              disabled={!isFormValid}
              className={`flex-1 ${
                form.type === "revenue"
                  ? "bg-gradient-to-r from-emerald-500 to-emerald-700 text-white"
                  : ""
              }`}
            >
              Salvar {form.type === "expense" ? "Despesa" : "Receita"}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        title={deleteTarget?.type === "expense" ? "Excluir Despesa" : "Excluir Receita"}
        description="Esta ação não poderá ser desfeita."
        onClose={() => setDeleteTarget(null)}
      >
        <div className="grid gap-4">
          <div className="rounded-2xl border border-white/10 bg-white/5 p-4 text-sm text-white/75">
            {deleteTarget ? (
              <>
                Confirma a exclusão do lançamento{" "}
                <span className="font-semibold text-white">{deleteTarget.description}</span> no valor
                de{" "}
                <span className="font-semibold text-white">
                  {formatCurrency(parseCurrency(deleteTarget.amount))}
                </span>
                ?
              </>
            ) : null}
          </div>
          <div className="flex flex-col gap-3 pt-2 sm:flex-row">
            <Button variant="secondary" onClick={() => setDeleteTarget(null)} className="flex-1">
              Cancelar
            </Button>
            <Button
              onClick={confirmDelete}
              className="flex-1 bg-gradient-to-r from-status-expired to-red-700 text-white"
            >
              Excluir
            </Button>
          </div>
        </div>
      </Modal>
    </main>
  );
}
