<script setup>
import { ref, onMounted, computed, watch, nextTick } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import api from '../services/api';

import { 
  LayoutDashboard, Search, User, LogOut, Plus, Edit3, Trash2, 
  BarChart3, Globe, Lock, CheckCircle2, XCircle, Link2, 
  ArrowLeft, ChevronRight, Inbox, Check, X, Menu, Share2, Users
} from 'lucide-vue-next';

const route = useRoute();
const router = useRouter();
const viewMode = ref('creator'); 
const loading = ref(true);
const mySurveys = ref([]);
const exploreSurveys = ref([]);
const isProfileOpen = ref(false);
const activeTab = ref('summary');
const searchQuery = ref('');

const isCreateOpen = ref(false);
const isEditing = ref(false);
const editingId = ref(null);


const surveyForm = ref({
  title: '',
  description: '',
  isPublic: true, 
  acceptingResponses: true,
  questions: [{ questionText: '', type: 'multiple-choice', options: ['', ''] }]
});

const selectedSurveyAnalytics = ref(null);
const activeSurvey = ref(null);
const currentQuestionIndex = ref(0);
const userAnswers = ref([]); 
const showThankYou = ref(false);
const showClosedMessage = ref(false);
const closedSurveyTitle = ref('');

// Share modal variables
const isShareModalOpen = ref(false);
const sharingSurvey = ref(null);
const allUsers = ref([]);
const selectedUsers = ref([]);
const shareSearchQuery = ref('');
const loadingUsers = ref(false);

const filteredUsers = computed(() => {
  if (!shareSearchQuery.value) return allUsers.value;
  const query = shareSearchQuery.value.toLowerCase();
  return allUsers.value.filter(u => 
    u.username.toLowerCase().includes(query) ||
    u.email.toLowerCase().includes(query)
  );
});

const filteredSurveys = computed(() => {
  const target = viewMode.value === 'creator' ? mySurveys.value : exploreSurveys.value;

  let filtered = target;
  // Backend already filters surveys by access permissions, so no need to filter here
  
  if (!searchQuery.value) return filtered;
  return filtered.filter(s => 
    s.title.toLowerCase().includes(searchQuery.value.toLowerCase()) ||
    s.description?.toLowerCase().includes(searchQuery.value.toLowerCase())
  );
});

const fetchData = async () => {
  loading.value = true;
  try {
    const res = await api.getDashboardData();
    mySurveys.value = res.data.mySurveys || [];
    exploreSurveys.value = res.data.explore || [];
    
    await checkAutoOpen(); 
  } catch (err) {
    console.error(err);
  } finally {
    loading.value = false;
  }
};


const copyLink = (id) => {
  const link = `${window.location.origin}/survey/${id}`;
  navigator.clipboard.writeText(link);
  alert("Link copied!");
};

const openAnalytics = async (survey) => {
  try {
    activeTab.value = 'summary';
    const res = await api.getSurveyAnalytics(survey._id);
    selectedSurveyAnalytics.value = res.data;
  } catch (err) {
    console.error(err);
  }
};

const openCreate = () => {
  isEditing.value = false;
  surveyForm.value = { 
    title: '', 
    description: '', 
    isPublic: true,
    acceptingResponses: true,
    questions: [{ questionText: '', type: 'multiple-choice', options: ['', ''] }] 
  };
  isCreateOpen.value = true;
};

const openEdit = (s) => {
  isEditing.value = true;
  editingId.value = s._id;
  surveyForm.value = JSON.parse(JSON.stringify(s));
  isCreateOpen.value = true;
};

const saveSurvey = async () => {
  try {
    if (isEditing.value) {
      await api.updateSurvey(editingId.value, surveyForm.value);
    } else {
      await api.createSurvey(surveyForm.value);
    }
    isCreateOpen.value = false;
    await fetchData();
  } catch (err) { 
    console.error(err);
  }
};

const confirmDelete = async (id) => {
  if (confirm("Delete this survey?")) {
    try {
      await api.deleteSurvey(id);
      await fetchData();
    } catch (err) { console.error(err); }
  }
};

const openShareModal = async (survey) => {
  sharingSurvey.value = survey;
  isShareModalOpen.value = true;
  shareSearchQuery.value = '';
  
  // Pre-select users who already have access
  selectedUsers.value = survey.allowedUsers ? survey.allowedUsers.map(u => u._id || u) : [];
  
  // Fetch all users
  loadingUsers.value = true;
  try {
    const res = await api.getAllUsers();
    allUsers.value = res.data.users || [];
  } catch (err) {
    console.error('Error fetching users:', err);
    alert('Failed to load users. Please try again.');
  } finally {
    loadingUsers.value = false;
  }
};

const toggleUserSelection = (userId) => {
  const index = selectedUsers.value.indexOf(userId);
  if (index > -1) {
    selectedUsers.value.splice(index, 1);
  } else {
    selectedUsers.value.push(userId);
  }
};

const shareSurvey = async () => {
  if (!sharingSurvey.value) return;
  
  try {
    await api.shareSurvey(sharingSurvey.value._id, selectedUsers.value);
    alert(`Survey shared with ${selectedUsers.value.length} user(s)!`);
    isShareModalOpen.value = false;
    await fetchData();
  } catch (err) {
    console.error('Error sharing survey:', err);
    alert('Failed to share survey. Please try again.');
  }
};

const closeShareModal = () => {
  isShareModalOpen.value = false;
  sharingSurvey.value = null;
  selectedUsers.value = [];
  allUsers.value = [];
  shareSearchQuery.value = '';
};

const startSurvey = (s) => {
 
  console.log("startSurvey function is now executing for:", s.title);

  activeSurvey.value = s;
  currentQuestionIndex.value = 0;
  
  if (s.questions) {
    userAnswers.value = s.questions.map((q) => {
      if (q.type === 'checkbox') return [];
      if (q.type === 'multiple-choice') return null;
      return '';
    });
  }
  showThankYou.value = false;
};
const handleCheckbox = (optIdx) => {
  const currentArr = userAnswers.value[currentQuestionIndex.value];
  const index = currentArr.indexOf(optIdx);
  if (index > -1) currentArr.splice(index, 1);
  else currentArr.push(optIdx);
};

const submitSurveyAnswers = async () => {
  try {
    const payload = {
      surveyId: activeSurvey.value._id,
      responses: activeSurvey.value.questions.map((q, idx) => ({
        questionIndex: idx,
        selectedOption: (() => {
          const answer = userAnswers.value[idx];
          if (q.type === 'checkbox') {
            return Array.isArray(answer)
              ? answer
                  .map((optIdx) => q.options?.[optIdx])
                  .filter((opt) => opt !== undefined)
              : [];
          }
          if (q.type === 'multiple-choice') {
            return answer !== null && answer !== undefined
              ? q.options?.[answer] ?? ""
              : "";
          }
          return answer || "";
        })()
      }))
    };

    await api.submitAnswer(payload);
    
    activeSurvey.value = null;
    showThankYou.value = true;
    await fetchData(); 
  } catch (err) {
    console.error("Submission failed:", err.response?.data);
    alert(err.response?.data?.error || "Check your answers and try again.");
  }
};
const handleLogout = () => {
  localStorage.removeItem('token');
  router.push('/login');
};

const checkAutoOpen = async () => {
  const autoOpenId = route.query.open;
  if (!autoOpenId) return;

  const allSurveys = [...mySurveys.value, ...exploreSurveys.value];
  let target = allSurveys.find(s => String(s._id) === String(autoOpenId));

  if (target) {
    await router.replace({ query: {} });

    if (!target.acceptingResponses) {
      closedSurveyTitle.value = target.title;
      showClosedMessage.value = true; 
      return; 
    }

    await nextTick();
    if (!mySurveys.value.find(s => String(s._id) === String(target._id))) {
      viewMode.value = 'respondent';
    }
    startSurvey(target);
  }
};


watch(() => route.query.open, (newId) => {
  if (newId && !activeSurvey.value && !loading.value) {
    checkAutoOpen();
  }
}, { immediate: true });

watch(() => loading.value, (newVal) => {
  if (newVal === false && route.query.open && !activeSurvey.value) {
    checkAutoOpen();
  }
});

onMounted(async () => {
  console.log("Dashboard Mounted. Loading data...");
  await fetchData();
  if (route.query.open) {
    checkAutoOpen();
  }
});
</script>

<template>
  <div class="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/20">
    
    <!-- Modern Header -->
    <header class="bg-white/80 backdrop-blur-xl sticky top-0 z-50 border-b border-slate-200/60 shadow-sm">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div class="flex items-center justify-between h-16">
          <!-- Logo -->
          <div class="flex items-center gap-3 cursor-pointer group" @click="fetchData">
            <div class="h-10 w-10 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center shadow-lg shadow-blue-500/20 group-hover:shadow-xl group-hover:shadow-blue-500/30 transition-all">
              <LayoutDashboard class="w-5 h-5 text-white" />
            </div>
            <div class="hidden sm:block">
              <h1 class="text-xl font-black tracking-tight text-slate-900">SurveyHub</h1>
              <p class="text-[10px] text-slate-500 font-semibold uppercase tracking-wider">Feedback Platform</p>
            </div>
          </div>

          <!-- Navigation Tabs -->
          <nav class="flex items-center gap-1 sm:gap-2 bg-slate-100/80 p-1 sm:p-1.5 rounded-xl">
            <button 
              @click="viewMode = 'creator'" 
              :class="viewMode === 'creator' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-600 hover:text-slate-900'" 
              class="px-3 sm:px-5 py-1.5 sm:py-2 rounded-lg text-xs sm:text-sm font-bold transition-all duration-200"
            >
              <span class="hidden sm:inline">My Surveys</span>
              <span class="sm:hidden">Mine</span>
            </button>
            <button 
              @click="viewMode = 'respondent'" 
              :class="viewMode === 'respondent' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-600 hover:text-slate-900'" 
              class="px-3 sm:px-5 py-1.5 sm:py-2 rounded-lg text-xs sm:text-sm font-bold transition-all duration-200"
            >
              <span class="hidden sm:inline">Explore</span>
              <span class="sm:hidden">Explore</span>
            </button>
          </nav>

          <!-- User Menu -->
          <div class="relative">
            <button 
              @click="isProfileOpen = !isProfileOpen" 
              class="flex items-center gap-2 p-2 pr-3 rounded-xl hover:bg-slate-100/80 transition-all"
            >
              <div class="h-9 w-9 rounded-lg bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white text-xs font-black shadow-md">
                <User class="w-4 h-4" />
              </div>
              <span class="hidden sm:block text-sm font-semibold text-slate-700">Account</span>
            </button>
            
            <transition name="dropdown">
              <div v-if="isProfileOpen" class="absolute right-0 mt-2 w-48 bg-white rounded-2xl shadow-xl border border-slate-100 py-2 overflow-hidden">
                <button 
                  @click="handleLogout" 
                  class="w-full flex items-center gap-3 px-4 py-3 text-sm font-semibold text-red-600 hover:bg-red-50 transition-colors"
                >
                  <LogOut class="w-4 h-4" />
                  <span>Log Out</span>
                </button>
              </div>
            </transition>
          </div>
        </div>
      </div>
    </header>

    <!-- Main Content -->
    <main class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      
      <!-- Search Bar (Mobile) -->
      <div class="lg:hidden mb-6">
        <div class="relative">
          <Search class="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
          <input 
            v-model="searchQuery" 
            type="text" 
            placeholder="Search surveys..." 
            class="w-full bg-white border border-slate-200 rounded-xl py-3 pl-12 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
          />
        </div>
      </div>

      <!-- Header Section -->
      <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-6 mb-8">
        <div class="flex-1">
          <div class="flex items-center gap-3 mb-3">
            <h2 class="text-3xl lg:text-4xl font-black tracking-tight text-slate-900">
              {{ viewMode === 'creator' ? 'My Surveys' : 'Explore Surveys' }}
            </h2>
          </div>
          <p class="text-slate-600 text-sm lg:text-base max-w-2xl">
            {{ viewMode === 'creator' 
              ? 'Create, manage, and analyze your surveys to gather valuable insights.' 
              : 'Discover and participate in surveys to share your valuable feedback.' 
            }}
          </p>
        </div>

        <!-- Search Bar (Desktop) -->
        <div class="hidden lg:block flex-shrink-0 w-full max-w-sm">
          <div class="relative">
            <Search class="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
            <input 
              v-model="searchQuery" 
              type="text" 
              placeholder="Search surveys..." 
              class="w-full bg-white border border-slate-200 rounded-xl py-3 pl-12 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
            />
          </div>
        </div>

        <!-- Create Button -->
        <button 
          v-if="viewMode === 'creator'" 
          @click="openCreate" 
          class="flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-xl font-bold text-sm shadow-lg shadow-blue-500/30 hover:shadow-xl hover:shadow-blue-500/40 transition-all duration-200 active:scale-[0.98]"
        >
          <Plus class="w-5 h-5" />
          <span>Create Survey</span>
        </button>
      </div>

      <!-- Loading State -->
      <div v-if="loading" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <div v-for="i in 6" :key="i" class="bg-white h-64 rounded-2xl border border-slate-200 animate-pulse"></div>
      </div>

      <!-- Surveys Grid -->
      <div v-else-if="filteredSurveys.length > 0">
        <transition-group name="card-list" tag="div" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <div 
            v-for="s in filteredSurveys" 
            :key="s._id" 
            class="group bg-white rounded-2xl border border-slate-200 hover:border-blue-300 hover:shadow-xl hover:shadow-blue-500/10 transition-all duration-300 overflow-hidden flex flex-col"
          >
            <!-- Card Header -->
            <div class="p-6 border-b border-slate-100">
              <div class="flex items-start justify-between gap-3 mb-4">
                <h3 class="text-lg font-bold text-slate-900 line-clamp-2 flex-1 group-hover:text-blue-600 transition-colors">
                  {{ s.title }}
                </h3>
                
                <!-- Actions Dropdown -->
                <div class="flex gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                  <button 
                    @click="copyLink(s._id)" 
                    class="p-2 rounded-lg hover:bg-slate-100 text-slate-600 hover:text-blue-600 transition-colors" 
                    title="Copy Link"
                  >
                    <Link2 class="w-4 h-4" />
                  </button>
                  <template v-if="viewMode === 'creator'">
                    <button 
                      v-if="!s.isPublic"
                      @click="openShareModal(s)" 
                      class="p-2 rounded-lg hover:bg-slate-100 text-slate-600 hover:text-emerald-600 transition-colors"
                      title="Share with Users"
                    >
                      <Share2 class="w-4 h-4" />
                    </button>
                    <button 
                      @click="openEdit(s)" 
                      class="p-2 rounded-lg hover:bg-slate-100 text-slate-600 hover:text-blue-600 transition-colors"
                    >
                      <Edit3 class="w-4 h-4" />
                    </button>
                    <button 
                      @click="confirmDelete(s._id)" 
                      class="p-2 rounded-lg hover:bg-red-50 text-slate-600 hover:text-red-600 transition-colors"
                    >
                      <Trash2 class="w-4 h-4" />
                    </button>
                  </template>
                </div>
              </div>

              <p class="text-sm text-slate-600 line-clamp-2 mb-4">
                {{ s.description || 'No description provided.' }}
              </p>

              <!-- Status Badges -->
              <div class="flex flex-wrap gap-2">
                <span 
                  :class="s.isPublic ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'"
                  class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border"
                >
                  <Globe v-if="s.isPublic" class="w-3 h-3" />
                  <Lock v-else class="w-3 h-3" />
                  {{ s.isPublic ? 'Public' : 'Private' }}
                </span>

                <span 
                  :class="s.acceptingResponses ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-slate-100 text-slate-600 border-slate-200'"
                  class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border"
                >
                  <div v-if="s.acceptingResponses" class="w-2 h-2 rounded-full bg-blue-600 animate-pulse"></div>
                  <XCircle v-else class="w-3 h-3" />
                  {{ s.acceptingResponses ? 'Active' : 'Closed' }}
                </span>
              </div>
            </div>

            <!-- Card Body -->
            <div class="p-6 flex-1 flex flex-col">
              <div class="flex items-center gap-4 mb-4 text-sm">
                <div class="flex items-center gap-2 text-slate-600">
                  <div class="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center">
                    <span class="text-blue-600 font-bold text-xs">{{ s.questions?.length || 0 }}</span>
                  </div>
                  <span class="font-medium">Questions</span>
                </div>
              </div>

              <!-- Action Button -->
              <button 
                @click="viewMode === 'creator' ? openAnalytics(s) : startSurvey(s)" 
                :class="[
                  viewMode === 'creator' 
                    ? 'bg-slate-900 hover:bg-blue-600 text-white' 
                    : (s.hasResponded || !s.acceptingResponses)
                      ? 'bg-slate-100 text-slate-400 cursor-not-allowed' 
                      : 'bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-500/20'
                ]"
                class="mt-auto w-full py-3 rounded-xl font-bold text-sm transition-all duration-200 flex items-center justify-center gap-2"
                :disabled="viewMode === 'respondent' && (s.hasResponded || !s.acceptingResponses)"
              >
                <BarChart3 v-if="viewMode === 'creator'" class="w-4 h-4" />
                <template v-if="viewMode === 'creator'">View Analytics</template>
                <template v-else-if="s.hasResponded">
                  <Check class="w-4 h-4" />
                  Completed
                </template>
                <template v-else-if="!s.acceptingResponses">Closed</template>
                <template v-else>
                  Take Survey
                  <ChevronRight class="w-4 h-4" />
                </template>
              </button>
            </div>
          </div>
        </transition-group>
      </div>

      <!-- Empty State -->
      <div v-else class="flex flex-col items-center justify-center py-20 text-center">
        <div class="w-20 h-20 mb-6 bg-slate-100 rounded-2xl flex items-center justify-center">
          <Inbox class="w-10 h-10 text-slate-400" />
        </div>
        <h3 class="text-2xl font-bold text-slate-900 mb-2">No surveys found</h3>
        <p class="text-slate-600 max-w-md mx-auto mb-6">
          {{ searchQuery ? 'Try adjusting your search terms' : viewMode === 'creator' ? 'Create your first survey to get started' : 'Check back later for new surveys' }}
        </p>
        <button 
          v-if="viewMode === 'creator' && !searchQuery" 
          @click="openCreate" 
          class="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-xl font-bold text-sm shadow-lg shadow-blue-500/30 transition-all"
        >
          <Plus class="w-5 h-5" />
          Create Your First Survey
        </button>
      </div>
    </main>

    <!-- Create/Edit Survey Modal -->
    <transition name="slide-fade">
      <div v-if="isCreateOpen" class="fixed inset-0 z-50 overflow-hidden">
        <div class="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" @click="isCreateOpen = false"></div>
        <div class="absolute right-0 top-0 h-full w-full sm:max-w-2xl bg-white shadow-2xl flex flex-col">
          
          <!-- Modal Header -->
          <div class="flex items-center justify-between px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-200 bg-white">
            <div>
              <h2 class="text-lg sm:text-xl font-bold text-slate-900">{{ isEditing ? 'Edit Survey' : 'Create New Survey' }}</h2>
              <p class="text-xs sm:text-sm text-slate-600">Design your survey questions</p>
            </div>
            <button 
              @click="isCreateOpen = false" 
              class="p-2 rounded-lg hover:bg-slate-100 text-slate-600 hover:text-slate-900 transition-colors"
            >
              <X class="w-5 h-5" />
            </button>
          </div>

          <!-- Modal Body -->
          <div class="flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-6 bg-slate-50">
            
            <!-- Survey Settings -->
            <div class="grid grid-cols-2 gap-3 mb-6">
              <button 
                @click="surveyForm.isPublic = !surveyForm.isPublic" 
                :class="surveyForm.isPublic ? 'bg-emerald-50 text-emerald-700 border-emerald-300' : 'bg-amber-50 text-amber-700 border-amber-300'"
                class="p-3 rounded-xl border-2 flex items-center justify-center gap-2 font-semibold text-sm transition-all hover:shadow-md"
              >
                <Globe v-if="surveyForm.isPublic" class="w-4 h-4" />
                <Lock v-else class="w-4 h-4" />
                {{ surveyForm.isPublic ? 'Public' : 'Private' }}
              </button>
              <button 
                @click="surveyForm.acceptingResponses = !surveyForm.acceptingResponses" 
                :class="surveyForm.acceptingResponses ? 'bg-blue-50 text-blue-700 border-blue-300' : 'bg-slate-100 text-slate-700 border-slate-300'"
                class="p-3 rounded-xl border-2 flex items-center justify-center gap-2 font-semibold text-sm transition-all hover:shadow-md"
              >
                <CheckCircle2 v-if="surveyForm.acceptingResponses" class="w-4 h-4" />
                <XCircle v-else class="w-4 h-4" />
                {{ surveyForm.acceptingResponses ? 'Active' : 'Closed' }}
              </button>
            </div>

            <!-- Survey Title & Description -->
            <div class="bg-white rounded-xl p-6 mb-6 border border-slate-200 shadow-sm">
              <input 
                v-model="surveyForm.title" 
                class="text-2xl font-bold w-full outline-none mb-3 text-slate-900 placeholder:text-slate-400" 
                placeholder="Survey Title" 
              />
              <textarea 
                v-model="surveyForm.description" 
                class="w-full text-slate-600 outline-none resize-none placeholder:text-slate-400" 
                placeholder="Brief description (optional)"
                rows="2"
              ></textarea>
            </div>

            <!-- Questions -->
            <div class="space-y-4">
              <div 
                v-for="(q, qIdx) in surveyForm.questions" 
                :key="qIdx" 
                class="bg-white rounded-xl p-4 sm:p-6 border border-slate-200 shadow-sm relative group hover:border-blue-300 transition-all"
              >
                <div class="flex flex-col sm:flex-row items-start gap-3 mb-4">
                  <div class="flex items-start gap-3 flex-1 w-full">
                    <span class="flex-shrink-0 w-6 h-6 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center text-xs font-bold">
                      {{ qIdx + 1 }}
                    </span>
                    <input 
                      v-model="q.questionText" 
                      class="flex-1 font-semibold text-slate-900 outline-none border-b-2 border-transparent focus:border-blue-500 pb-1 placeholder:text-slate-400" 
                      placeholder="Enter your question" 
                    />
                  </div>
                  <select 
                    v-model="q.type" 
                    class="w-full sm:w-auto bg-white sm:bg-slate-100 border border-slate-300 sm:border-slate-200 rounded-lg px-3 py-2 sm:py-1.5 text-sm sm:text-xs font-semibold cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500 sm:focus:ring-blue-500/20 ml-9 sm:ml-0"
                  >
                    <option value="multiple-choice">Single Choice</option>
                    <option value="checkbox">Multiple Choice</option>
                    <option value="text">Text</option>
                  </select>
                </div>
                
                <div v-if="q.type !== 'text'" class="space-y-2 ml-9">
                  <div v-for="(opt, oIdx) in q.options" :key="oIdx" class="flex items-center gap-2 group/option">
                    <div 
                      :class="q.type === 'checkbox' ? 'rounded-md' : 'rounded-full'" 
                      class="w-4 h-4 border-2 border-slate-300 flex-shrink-0"
                    ></div>
                    <input 
                      v-model="q.options[oIdx]" 
                      class="flex-1 p-2 text-sm outline-none border-b border-slate-200 focus:border-blue-500 placeholder:text-slate-400" 
                      placeholder="Option text" 
                    />
                    <button 
                      v-if="q.options.length > 2"
                      @click="q.options.splice(oIdx, 1)" 
                      class="opacity-100 sm:opacity-0 sm:group-hover/option:opacity-100 text-slate-400 hover:text-red-500 transition-all flex-shrink-0"
                    >
                      <X class="w-4 h-4" />
                    </button>
                  </div>
                  <button 
                    @click="q.options.push('')" 
                    class="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1 mt-2"
                  >
                    <Plus class="w-3 h-3" />
                    Add Option
                  </button>
                </div>
                
                <button 
                  v-if="surveyForm.questions.length > 1"
                  @click="surveyForm.questions.splice(qIdx, 1)" 
                  class="absolute top-3 sm:top-4 right-3 sm:right-4 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 p-1.5 sm:p-2 rounded-lg hover:bg-red-50 text-slate-400 hover:text-red-600 transition-all"
                  title="Delete question"
                >
                  <Trash2 class="w-4 h-4" />
                </button>
              </div>

              <!-- Add Question Button -->
              <button 
                @click="surveyForm.questions.push({questionText: '', type: 'multiple-choice', options: ['','']})" 
                class="w-full py-3 sm:py-4 bg-white border-2 border-dashed border-slate-300 hover:border-blue-400 rounded-xl font-semibold text-sm sm:text-base text-slate-600 hover:text-blue-600 transition-all flex items-center justify-center gap-2"
              >
                <Plus class="w-4 h-4 sm:w-5 sm:h-5" />
                Add Question
              </button>
            </div>
          </div>

          <!-- Modal Footer -->
          <div class="px-4 sm:px-6 py-3 sm:py-4 border-t border-slate-200 bg-white flex flex-col sm:flex-row gap-2 sm:gap-3">
            <button 
              @click="isCreateOpen = false" 
              class="flex-1 py-2.5 sm:py-3 rounded-xl border-2 border-slate-300 font-semibold text-sm sm:text-base text-slate-700 hover:bg-slate-50 transition-all"
            >
              Cancel
            </button>
            <button 
              @click="saveSurvey" 
              class="flex-1 py-2.5 sm:py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-sm sm:text-base shadow-lg shadow-blue-500/30 transition-all active:scale-[0.98]"
            >
              {{ isEditing ? 'Save Changes' : 'Create Survey' }}
            </button>
          </div>
        </div>
      </div>
    </transition>

    <!-- Analytics Modal -->
    <transition name="fade-scale">
      <div v-if="selectedSurveyAnalytics" class="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/50 backdrop-blur-sm">
        <div class="bg-white w-full max-w-5xl rounded-2xl shadow-2xl max-h-[90vh] overflow-hidden flex flex-col">
          
          <!-- Modal Header -->
          <div class="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-200">
            <div class="flex justify-between items-start gap-2 sm:gap-4">
              <div class="flex-1 min-w-0">
                <h2 class="text-lg sm:text-2xl font-bold text-slate-900 mb-1 truncate">{{ selectedSurveyAnalytics.title }}</h2>
                <p class="text-xs sm:text-sm text-slate-600">
                  <span class="font-semibold text-blue-600">{{ selectedSurveyAnalytics.totalResponses }}</span> 
                  {{ selectedSurveyAnalytics.totalResponses === 1 ? 'Response' : 'Responses' }}
                </p>
              </div>
              <button 
                @click="selectedSurveyAnalytics = null" 
                class="p-2 rounded-lg hover:bg-slate-100 text-slate-600 hover:text-slate-900 transition-colors flex-shrink-0"
              >
                <X class="w-5 h-5" />
              </button>
            </div>
            
            <!-- Tabs -->
            <div class="flex gap-4 sm:gap-6 mt-4 sm:mt-6">
              <button 
                @click="activeTab = 'summary'" 
                :class="activeTab === 'summary' ? 'text-blue-600 border-blue-600' : 'text-slate-600 border-transparent hover:text-slate-900'" 
                class="pb-3 font-semibold text-xs sm:text-sm border-b-2 transition-all"
              >
                Summary
              </button>
              <button 
                @click="activeTab = 'individual'" 
                :class="activeTab === 'individual' ? 'text-blue-600 border-blue-600' : 'text-slate-600 border-transparent hover:text-slate-900'" 
                class="pb-3 font-semibold text-xs sm:text-sm border-b-2 transition-all"
              >
                Individual Responses
              </button>
            </div>
          </div>

          <!-- Modal Body -->
          <div class="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-50">
            
            <!-- Summary Tab -->
            <div v-if="activeTab === 'summary'" class="space-y-6">
              <div v-for="(q, idx) in selectedSurveyAnalytics.questions" :key="idx" class="bg-white rounded-xl p-6 border border-slate-200 shadow-sm">
                <div class="mb-6">
                  <span class="text-xs font-semibold text-slate-500 mb-2 block">Question {{ idx + 1 }}</span>
                  <h3 class="text-lg font-bold text-slate-900">{{ q.questionText }}</h3>
                </div>
                
                <div v-if="q.type !== 'text'" class="space-y-4">
                  <div v-for="opt in q.processedOptions" :key="opt.text" class="space-y-2">
                    <div class="flex justify-between items-center text-sm">
                      <span class="font-medium text-slate-700">{{ opt.text }}</span>
                      <span class="font-bold text-blue-600">{{ opt.count }} ({{ opt.percentage || 0 }}%)</span>
                    </div>
                    <div class="w-full h-10 bg-slate-100 rounded-lg overflow-hidden">
                      <div 
                        class="h-full bg-gradient-to-r from-blue-500 to-blue-600 rounded-lg transition-all duration-700 ease-out flex items-center justify-end pr-3" 
                        :style="{ width: (opt.percentage || 0) + '%' }"
                      >
                        <span v-if="opt.percentage > 10" class="text-white text-xs font-bold">{{ opt.percentage }}%</span>
                      </div>
                    </div>
                  </div>
                </div>
                
                <div v-else class="space-y-3">
                  <div v-if="q.textResponses.length === 0" class="text-center py-4 text-slate-400 text-sm">
                    No text responses yet
                  </div>
                  <div v-for="(txt, ti) in q.textResponses" :key="ti" class="p-4 bg-slate-50 rounded-lg text-sm text-slate-700 border border-slate-200">
                    "{{ txt }}"
                  </div>
                </div>
              </div>
            </div>

            <!-- Individual Responses Tab -->
            <div v-if="activeTab === 'individual'" class="space-y-4">
              <div v-if="selectedSurveyAnalytics.individualResponses.length === 0" class="bg-white rounded-xl p-12 text-center border border-slate-200">
                <div class="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Inbox class="w-8 h-8 text-slate-400" />
                </div>
                <h3 class="text-lg font-bold text-slate-900 mb-2">No responses yet</h3>
                <p class="text-slate-600 text-sm">Responses will appear here once users complete your survey</p>
              </div>
              
              <div v-for="(resp, rIdx) in selectedSurveyAnalytics.individualResponses" :key="rIdx" class="bg-white rounded-xl p-6 border border-slate-200 shadow-sm">
                <div class="flex items-center justify-between mb-5 pb-4 border-b border-slate-100">
                  <div>
                    <p class="font-bold text-slate-900">{{ resp.username }}</p>
                    <p class="text-xs text-slate-500">{{ resp.email }}</p>
                  </div>
                  <span class="text-xs bg-slate-100 px-3 py-1.5 rounded-full font-medium text-slate-600">
                    {{ new Date(resp.submittedAt).toLocaleDateString() }}
                  </span>
                </div>
                
                <div class="space-y-4">
                  <div v-for="(ans, aIdx) in resp.answers" :key="aIdx">
                    <p class="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">{{ ans.question }}</p>
                    <p class="text-slate-900 font-medium">
                      {{ Array.isArray(ans.answer) ? ans.answer.join(', ') : (ans.answer || 'No answer') }}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </transition>

    <!-- Survey Taking Interface -->
    <transition name="fade">
      <div v-if="activeSurvey" class="fixed inset-0 z-[100] bg-white flex flex-col">
        
        <!-- Progress Bar -->
        <div class="h-1.5 w-full bg-slate-100">
          <div 
            class="h-full bg-gradient-to-r from-blue-500 to-indigo-600 transition-all duration-500 ease-out" 
            :style="{ width: `${((currentQuestionIndex + 1) / activeSurvey.questions.length) * 100}%` }"
          ></div>
        </div>

        <!-- Header -->
        <div class="px-4 sm:px-6 lg:px-8 py-4 border-b border-slate-100 bg-white">
          <div class="max-w-4xl mx-auto flex items-center justify-between">
            <button 
              @click="activeSurvey = null" 
              class="flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-slate-900 transition-colors"
            >
              <ArrowLeft class="w-4 h-4" />
              <span class="hidden sm:inline">Exit Survey</span>
            </button>
            <div class="text-sm font-semibold text-slate-600">
              <span class="text-blue-600">{{ currentQuestionIndex + 1 }}</span> / {{ activeSurvey.questions.length }}
            </div>
          </div>
        </div>

        <!-- Question Content -->
        <div class="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-12">
          <div class="max-w-3xl mx-auto">
            
            <!-- Question Number -->
            <div class="mb-6">
              <span class="inline-block px-3 py-1 bg-blue-50 text-blue-600 text-xs font-bold rounded-lg">
                Question {{ currentQuestionIndex + 1 }} of {{ activeSurvey.questions.length }}
              </span>
            </div>

            <!-- Question Text -->
            <h1 class="text-2xl sm:text-3xl lg:text-4xl font-bold text-slate-900 mb-10 leading-tight">
              {{ activeSurvey.questions[currentQuestionIndex].questionText }}
            </h1>
            
            <!-- Answer Options -->
            <div class="space-y-3">
              
              <!-- Multiple Choice (Single Select) -->
              <template v-if="activeSurvey.questions[currentQuestionIndex].type === 'multiple-choice'">
                <button 
                  v-for="(opt, optIdx) in activeSurvey.questions[currentQuestionIndex].options" 
                  :key="`${currentQuestionIndex}-${optIdx}`" 
                  @click="userAnswers[currentQuestionIndex] = optIdx"
                  :class="userAnswers[currentQuestionIndex] === optIdx ? 'border-blue-600 bg-blue-50 ring-2 ring-blue-500/20' : 'border-slate-200 hover:border-blue-300 hover:bg-slate-50'"
                  class="w-full p-5 text-left border-2 rounded-xl font-medium text-base flex justify-between items-center transition-all duration-200"
                >
                  <span class="text-slate-900">{{ opt }}</span>
                  <div 
                    class="w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-all" 
                    :class="userAnswers[currentQuestionIndex] === optIdx ? 'border-blue-600 bg-blue-600' : 'border-slate-300'"
                  >
                    <div v-if="userAnswers[currentQuestionIndex] === optIdx" class="w-2 h-2 bg-white rounded-full"></div>
                  </div>
                </button>
              </template>
              
              <!-- Checkbox (Multiple Select) -->
              <template v-else-if="activeSurvey.questions[currentQuestionIndex].type === 'checkbox'">
                <button 
                  v-for="(opt, optIdx) in activeSurvey.questions[currentQuestionIndex].options" 
                  :key="`${currentQuestionIndex}-${optIdx}`" 
                  @click="handleCheckbox(optIdx)"
                  :class="userAnswers[currentQuestionIndex].includes(optIdx) ? 'border-blue-600 bg-blue-50 ring-2 ring-blue-500/20' : 'border-slate-200 hover:border-blue-300 hover:bg-slate-50'"
                  class="w-full p-5 text-left border-2 rounded-xl font-medium text-base flex justify-between items-center transition-all duration-200"
                >
                  <span class="text-slate-900">{{ opt }}</span>
                  <div 
                    class="w-5 h-5 rounded-md border-2 flex items-center justify-center flex-shrink-0 transition-all" 
                    :class="userAnswers[currentQuestionIndex].includes(optIdx) ? 'border-blue-600 bg-blue-600' : 'border-slate-300'"
                  >
                    <Check v-if="userAnswers[currentQuestionIndex].includes(optIdx)" class="text-white w-3.5 h-3.5" />
                  </div>
                </button>
              </template>

              <!-- Text Input -->
              <template v-else>
                <textarea 
                  v-model="userAnswers[currentQuestionIndex]" 
                  class="w-full p-5 bg-white border-2 border-slate-200 rounded-xl outline-none text-base focus:border-blue-600 focus:ring-4 focus:ring-blue-500/10 transition-all resize-none placeholder:text-slate-400" 
                  placeholder="Type your answer here..."
                  rows="5"
                ></textarea>
              </template>
            </div>
          </div>
        </div>

        <!-- Navigation Footer -->
        <div class="px-4 sm:px-6 lg:px-8 py-4 sm:py-6 border-t border-slate-100 bg-white">
          <div class="max-w-3xl mx-auto flex justify-between items-center gap-2 sm:gap-4">
            <button 
              @click="currentQuestionIndex--" 
              :disabled="currentQuestionIndex === 0" 
              class="px-4 sm:px-6 py-2.5 sm:py-3 rounded-xl border-2 border-slate-200 font-semibold text-sm sm:text-base text-slate-700 hover:bg-slate-50 disabled:opacity-0 disabled:pointer-events-none transition-all"
            >
              Back
            </button>
            
            <div class="flex-1"></div>
            
            <button 
              v-if="currentQuestionIndex < activeSurvey.questions.length - 1" 
              @click="currentQuestionIndex++" 
              :disabled="activeSurvey.questions[currentQuestionIndex].type === 'checkbox' ? userAnswers[currentQuestionIndex].length === 0 : (userAnswers[currentQuestionIndex] === null || userAnswers[currentQuestionIndex] === '')" 
              class="px-6 sm:px-8 py-2.5 sm:py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-sm sm:text-base transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-blue-500/30"
            >
              Next
            </button>
            
            <button 
              v-else 
              @click="submitSurveyAnswers" 
              :disabled="activeSurvey.questions[currentQuestionIndex].type === 'checkbox' ? userAnswers[currentQuestionIndex].length === 0 : (userAnswers[currentQuestionIndex] === null || userAnswers[currentQuestionIndex] === '')"
              class="px-6 sm:px-8 py-2.5 sm:py-3 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-xl font-bold text-sm sm:text-base transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed shadow-xl shadow-blue-500/40"
            >
              Submit
            </button>
          </div>
        </div>
      </div>
    </transition>

    <!-- Thank You Modal -->
    <transition name="fade-scale">
      <div v-if="showThankYou" class="fixed inset-0 z-[110] bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center p-6">
        <div class="text-center max-w-md">
          <div class="w-20 h-20 bg-white rounded-full flex items-center justify-center mx-auto mb-6 shadow-2xl">
            <CheckCircle2 class="w-10 h-10 text-blue-600" />
          </div>
          <h2 class="text-4xl sm:text-5xl font-black text-white mb-4">Thank You!</h2>
          <p class="text-blue-100 text-lg mb-8">Your response has been recorded successfully.</p>
          <button 
            @click="showThankYou = false" 
            class="bg-white text-blue-600 px-8 py-4 rounded-xl font-bold hover:shadow-2xl transition-all hover:scale-105 active:scale-95"
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    </transition>

    <!-- Closed Survey Modal -->
    <transition name="fade-scale">
      <div v-if="showClosedMessage" class="fixed inset-0 z-[120] flex items-center justify-center p-6 bg-slate-900/50 backdrop-blur-sm">
        <div class="relative bg-white w-full max-w-md rounded-2xl p-8 text-center shadow-2xl">
          <div class="w-16 h-16 bg-amber-50 rounded-full flex items-center justify-center mx-auto mb-6">
            <Lock class="w-8 h-8 text-amber-600" />
          </div>
          
          <h3 class="text-2xl font-bold text-slate-900 mb-3">Survey Closed</h3>
          <p class="text-slate-600 mb-8">
            The survey <span class="font-semibold text-slate-900">"{{ closedSurveyTitle }}"</span> is no longer accepting responses.
          </p>
          
          <button 
            @click="showClosedMessage = false" 
            class="w-full bg-slate-900 hover:bg-slate-800 text-white py-3 rounded-xl font-bold transition-all"
          >
            Got it
          </button>
        </div>
      </div>
    </transition>

    <!-- Share Survey Modal -->
    <transition name="fade-scale">
      <div v-if="isShareModalOpen" class="fixed inset-0 z-[120] flex items-center justify-center p-2 sm:p-6 bg-slate-900/50 backdrop-blur-sm">
        <div class="bg-white rounded-2xl sm:rounded-3xl shadow-2xl max-w-2xl w-full max-h-[90vh] sm:max-h-[80vh] flex flex-col animate-fadeInScale">
          <!-- Modal Header -->
          <div class="p-4 sm:p-6 border-b border-slate-200 flex items-center justify-between">
            <div class="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
              <div class="w-8 h-8 sm:w-10 sm:h-10 bg-emerald-100 rounded-xl flex items-center justify-center flex-shrink-0">
                <Share2 class="w-4 h-4 sm:w-5 sm:h-5 text-emerald-600" />
              </div>
              <div class="min-w-0 flex-1">
                <h3 class="text-base sm:text-xl font-bold text-slate-900">Share Survey</h3>
                <p class="text-xs sm:text-sm text-slate-600 truncate">{{ sharingSurvey?.title }}</p>
              </div>
            </div>
            <button @click="closeShareModal" class="p-2 hover:bg-slate-100 rounded-lg transition-colors flex-shrink-0">
              <X class="w-5 h-5 text-slate-600" />
            </button>
          </div>

          <!-- Modal Body -->
          <div class="flex-1 overflow-y-auto p-4 sm:p-6 custom-scrollbar">
            <!-- Info Banner -->
            <div class="mb-4 sm:mb-6 p-3 sm:p-4 bg-blue-50 border border-blue-200 rounded-xl flex items-start gap-2 sm:gap-3">
              <div class="flex-shrink-0 w-5 h-5 bg-blue-500 rounded-full flex items-center justify-center mt-0.5">
                <svg class="w-3 h-3 text-white" fill="currentColor" viewBox="0 0 20 20">
                  <path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clip-rule="evenodd"></path>
                </svg>
              </div>
              <div class="flex-1 text-xs sm:text-sm">
                <p class="font-semibold text-blue-900 mb-1">Private Survey Access</p>
                <p class="text-blue-700">Select users who can access this private survey. Only selected users will be able to view and respond to it.</p>
              </div>
            </div>

            <!-- Search Bar -->
            <div class="mb-4">
              <div class="relative">
                <Search class="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                <input
                  v-model="shareSearchQuery"
                  type="text"
                  placeholder="Search by username or email..."
                  class="w-full pl-10 pr-4 py-3 border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
                />
              </div>
            </div>

            <!-- Selected Count -->
            <div class="mb-4 flex items-center justify-between">
              <p class="text-sm text-slate-600">
                <span class="font-semibold text-slate-900">{{ selectedUsers.length }}</span> user(s) selected
              </p>
              <button 
                v-if="selectedUsers.length > 0"
                @click="selectedUsers = []"
                class="text-sm text-red-600 hover:text-red-700 font-medium"
              >
                Clear All
              </button>
            </div>

            <!-- User List -->
            <div v-if="loadingUsers" class="flex items-center justify-center py-12">
              <div class="animate-spin rounded-full h-10 w-10 border-4 border-emerald-500 border-t-transparent"></div>
            </div>

            <div v-else-if="filteredUsers.length === 0" class="text-center py-12">
              <Users class="w-12 h-12 text-slate-300 mx-auto mb-3" />
              <p class="text-slate-600">No users found</p>
            </div>

            <div v-else class="space-y-2">
              <button
                v-for="user in filteredUsers"
                :key="user._id"
                @click="toggleUserSelection(user._id)"
                class="w-full p-4 rounded-xl border-2 transition-all text-left hover:bg-slate-50"
                :class="selectedUsers.includes(user._id) 
                  ? 'border-emerald-500 bg-emerald-50' 
                  : 'border-slate-200'"
              >
                <div class="flex items-center justify-between gap-3">
                  <div class="flex items-center gap-3 flex-1">
                    <div class="w-10 h-10 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-full flex items-center justify-center flex-shrink-0">
                      <span class="text-white font-bold text-sm">{{ user.username.charAt(0).toUpperCase() }}</span>
                    </div>
                    <div class="flex-1 min-w-0">
                      <p class="font-semibold text-slate-900 truncate">{{ user.username }}</p>
                      <p class="text-sm text-slate-600 truncate">{{ user.email }}</p>
                    </div>
                  </div>
                  <div 
                    class="w-6 h-6 rounded-md border-2 flex items-center justify-center flex-shrink-0 transition-all"
                    :class="selectedUsers.includes(user._id) 
                      ? 'border-emerald-500 bg-emerald-500' 
                      : 'border-slate-300'"
                  >
                    <Check v-if="selectedUsers.includes(user._id)" class="w-4 h-4 text-white" />
                  </div>
                </div>
              </button>
            </div>
          </div>

          <!-- Modal Footer -->
          <div class="p-4 sm:p-6 border-t border-slate-200 flex flex-col sm:flex-row gap-2 sm:gap-3">
            <button
              @click="closeShareModal"
              class="flex-1 px-4 sm:px-6 py-2.5 sm:py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold text-sm sm:text-base transition-colors"
            >
              Cancel
            </button>
            <button
              @click="shareSurvey"
              :disabled="selectedUsers.length === 0"
              class="flex-1 px-4 sm:px-6 py-2.5 sm:py-3 bg-gradient-to-r from-emerald-600 to-green-600 hover:from-emerald-700 hover:to-green-700 text-white rounded-xl font-semibold text-sm sm:text-base transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              <Share2 class="w-4 h-4 sm:w-5 sm:h-5" />
              Share Survey
            </button>
          </div>
        </div>
      </div>
    </transition>
  </div>
</template>

<style scoped>
/* Slide Transition (for side panel) */
.slide-fade-enter-active, 
.slide-fade-leave-active {
  transition: all 0.4s cubic-bezier(0.4, 0, 0.2, 1);
}
.slide-fade-enter-from {
  opacity: 0;
  transform: translateX(100%);
}
.slide-fade-leave-to {
  opacity: 0;
  transform: translateX(50%);
}

/* Dropdown Transition */
.dropdown-enter-active,
.dropdown-leave-active {
  transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
}
.dropdown-enter-from {
  opacity: 0;
  transform: translateY(-10px) scale(0.95);
}
.dropdown-leave-to {
  opacity: 0;
  transform: translateY(-5px) scale(0.98);
}

/* Fade Transition */
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.3s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

/* Fade Scale Transition (for modals) */
.fade-scale-enter-active,
.fade-scale-leave-active {
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}
.fade-scale-enter-from {
  opacity: 0;
  transform: scale(0.95);
}
.fade-scale-leave-to {
  opacity: 0;
  transform: scale(0.98);
}

/* Card List Transition */
.card-list-move,
.card-list-enter-active,
.card-list-leave-active {
  transition: all 0.5s cubic-bezier(0.4, 0, 0.2, 1);
}
.card-list-enter-from {
  opacity: 0;
  transform: translateY(20px);
}
.card-list-leave-to {
  opacity: 0;
  transform: scale(0.95);
}
.card-list-leave-active {
  position: absolute;
}

/* Custom Scrollbar */
.custom-scrollbar::-webkit-scrollbar {
  width: 8px;
  height: 8px;
}
.custom-scrollbar::-webkit-scrollbar-track {
  background: #f1f5f9;
  border-radius: 10px;
}
.custom-scrollbar::-webkit-scrollbar-thumb {
  background: #cbd5e1;
  border-radius: 10px;
}
.custom-scrollbar::-webkit-scrollbar-thumb:hover {
  background: #94a3b8;
}
</style>