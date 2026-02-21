<script setup>
import { ref, onMounted, computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ArrowLeft, ChevronRight, Check } from 'lucide-vue-next';
import axios from 'axios';

const route = useRoute();
const router = useRouter();

const survey = ref(null);
const loading = ref(true);
const error = ref(null);
const answers = ref([]);
const currentStep = ref(0);
const isSubmitting = ref(false);
const submitSuccess = ref(false);

const progress = computed(() => {
  if (!survey.value || survey.value.questions.length === 0) return 0;
  const answered = answers.value.filter(a => {
    if (Array.isArray(a)) return a.length > 0;
    return a !== null && a !== undefined && a !== '';
  }).length;
  return Math.round((answered / survey.value.questions.length) * 100);
});

const canSubmit = computed(() => {
  if (!survey.value) return false;
  // Check that all questions have been answered
  return answers.value.every((a, idx) => {
    const q = survey.value.questions[idx];
    if (q.type === 'checkbox') {
      return Array.isArray(a) && a.length > 0;
    }
    return a !== null && a !== undefined && a !== '';
  });
});

onMounted(async () => {
  await fetchPublicSurvey();
});

const fetchPublicSurvey = async () => {
  try {
    loading.value = true;
    error.value = null;
    const surveyId = route.params.id;
    
    const response = await axios.get(`http://localhost:5050/api/surveys/public/${surveyId}`);
    
    survey.value = response.data.survey;
    
    // Initialize answers
    answers.value = survey.value.questions.map(q => {
      if (q.type === 'checkbox') return [];
      if (q.type === 'text') return '';
      return null;
    });
    
    loading.value = false;
  } catch (err) {
    console.error('Error fetching public survey:', err);
    loading.value = false;
    
    if (err.response) {
      error.value = err.response.data.message || 'Failed to load survey';
    } else {
      error.value = 'Network error. Please check your connection.';
    }
  }
};

const handleMultipleChoice = (questionIdx, optionIdx) => {
  answers.value[questionIdx] = survey.value.questions[questionIdx].options[optionIdx];
};

const handleCheckbox = (questionIdx, optionIdx) => {
  const optionText = survey.value.questions[questionIdx].options[optionIdx];
  const currentAnswers = answers.value[questionIdx] || [];
  
  if (currentAnswers.includes(optionText)) {
    answers.value[questionIdx] = currentAnswers.filter(a => a !== optionText);
  } else {
    answers.value[questionIdx] = [...currentAnswers, optionText];
  }
};

const nextQuestion = () => {
  if (currentStep.value < survey.value.questions.length - 1) {
    currentStep.value++;
  }
};

const prevQuestion = () => {
  if (currentStep.value > 0) {
    currentStep.value--;
  }
};

const submitSurvey = async () => {
  if (!canSubmit.value || isSubmitting.value) return;
  
  isSubmitting.value = true;
  
  try {
    const responsesPayload = answers.value.map((answer, idx) => ({
      questionIndex: idx,
      selectedOption: answer
    }));
    
    await axios.post('http://localhost:5050/api/surveys/public/answer', {
      surveyId: survey.value._id,
      responses: responsesPayload
    });
    
    submitSuccess.value = true;
  } catch (err) {
    console.error('Error submitting survey:', err);
    alert(err.response?.data?.message || 'Failed to submit survey. Please try again.');
  } finally {
    isSubmitting.value = false;
  }
};

const goToLogin = () => {
  router.push('/login');
};

const goHome = () => {
  router.push('/');
};
</script>

<template>
  <div class="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-slate-100">
    <!-- Loading State -->
    <div v-if="loading" class="min-h-screen flex items-center justify-center">
      <div class="text-center">
        <div class="inline-block animate-spin rounded-full h-12 w-12 border-4 border-blue-500 border-t-transparent"></div>
        <p class="mt-4 text-slate-600 font-medium">Loading survey...</p>
      </div>
    </div>

    <!-- Error State -->
    <div v-else-if="error" class="min-h-screen flex items-center justify-center p-4">
      <div class="bg-white rounded-2xl shadow-xl p-8 max-w-md w-full text-center">
        <div class="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <svg class="w-8 h-8 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path>
          </svg>
        </div>
        <h2 class="text-2xl font-bold text-slate-800 mb-2">Unable to Load Survey</h2>
        <p class="text-slate-600 mb-6">{{ error }}</p>
        <div class="flex gap-3">
          <button @click="goHome" class="flex-1 px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg transition-colors">
            Go Home
          </button>
          <button @click="goToLogin" class="flex-1 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors">
            Login
          </button>
        </div>
      </div>
    </div>

    <!-- Success State -->
    <div v-else-if="submitSuccess" class="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-green-50 via-emerald-50 to-teal-50">
      <div class="bg-white rounded-3xl shadow-2xl p-12 max-w-lg w-full text-center relative overflow-hidden">
        <!-- Decorative Background Elements -->
        <div class="absolute top-0 right-0 w-32 h-32 bg-green-100 rounded-full -mr-16 -mt-16 opacity-50"></div>
        <div class="absolute bottom-0 left-0 w-24 h-24 bg-emerald-100 rounded-full -ml-12 -mb-12 opacity-50"></div>
        
        <!-- Success Animation Container -->
        <div class="relative z-10">
          <!-- Checkmark with Animation -->
          <div class="relative mx-auto mb-8">
            <div class="w-24 h-24 bg-gradient-to-br from-green-400 to-emerald-500 rounded-full flex items-center justify-center mx-auto shadow-lg shadow-green-500/30 animate-bounce">
              <Check class="w-12 h-12 text-white stroke-[3]" />
            </div>
            <!-- Success Rings -->
            <div class="absolute inset-0 w-24 h-24 mx-auto border-4 border-green-300 rounded-full animate-ping opacity-75"></div>
          </div>

          <!-- Success Message -->
          <h2 class="text-4xl font-bold text-slate-800 mb-4 bg-clip-text text-transparent bg-gradient-to-r from-green-600 to-emerald-600">
            Thank You!
          </h2>
          <p class="text-lg text-slate-600 mb-3">
            Your response has been submitted successfully.
          </p>
          <p class="text-sm text-slate-500">
            We appreciate you taking the time to complete this survey.
          </p>

          <!-- Survey Title Reminder -->
          <div v-if="survey" class="mt-8 pt-6 border-t border-slate-200">
            <p class="text-xs text-slate-400 uppercase tracking-wide font-semibold mb-2">Survey Completed</p>
            <p class="text-sm font-medium text-slate-700">{{ survey.title }}</p>
          </div>
        </div>
      </div>
    </div>

    <!-- Survey Display -->
    <div v-else-if="survey" class="min-h-screen flex items-center justify-center p-4">
      <div class="w-full max-w-3xl">
        <!-- Survey Header -->
        <div class="bg-white rounded-2xl shadow-xl mb-6 p-8">
          <div class="mb-6">
            <h1 class="text-3xl font-bold text-slate-800 mb-2">{{ survey.title }}</h1>
            <p v-if="survey.description" class="text-slate-600">{{ survey.description }}</p>
            <p class="text-sm text-slate-500 mt-2">by {{ survey.creator?.username || 'Anonymous' }}</p>
          </div>
          
          <!-- Progress Bar -->
          <div class="space-y-2">
            <div class="flex justify-between items-center text-sm">
              <span class="text-slate-600 font-medium">Progress</span>
              <span class="text-blue-600 font-semibold">{{ progress }}%</span>
            </div>
            <div class="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
              <div 
                class="h-full bg-gradient-to-r from-blue-500 to-blue-600 transition-all duration-300 ease-out"
                :style="{ width: progress + '%' }"
              ></div>
            </div>
            <p class="text-xs text-slate-500">
              Question {{ currentStep + 1 }} of {{ survey.questions.length }}
            </p>
          </div>
        </div>

        <!-- Question Card -->
        <div class="bg-white rounded-2xl shadow-xl p-8">
          <div class="mb-6">
            <div class="flex items-start gap-3 mb-4">
              <span class="flex-shrink-0 w-8 h-8 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center font-semibold text-sm">
                {{ currentStep + 1 }}
              </span>
              <div class="flex-1">
                <h2 class="text-xl font-semibold text-slate-800">
                  {{ survey.questions[currentStep].questionText }}
                </h2>
                <p class="text-sm text-slate-500 mt-1">
                  {{ survey.questions[currentStep].type === 'multiple-choice' ? 'Choose one' : 
                     survey.questions[currentStep].type === 'checkbox' ? 'Choose all that apply' : 
                     'Enter your answer' }}
                </p>
              </div>
            </div>
          </div>

          <!-- Multiple Choice -->
          <div v-if="survey.questions[currentStep].type === 'multiple-choice'" class="space-y-3">
            <button
              v-for="(option, optIdx) in survey.questions[currentStep].options"
              :key="optIdx"
              @click="handleMultipleChoice(currentStep, optIdx)"
              class="w-full text-left p-4 rounded-xl border-2 transition-all group"
              :class="answers[currentStep] === option
                ? 'border-blue-500 bg-blue-50'
                : 'border-slate-200 hover:border-blue-300 hover:bg-slate-50'"
            >
              <div class="flex items-center gap-3">
                <div class="flex-shrink-0 w-5 h-5 rounded-full border-2 flex items-center justify-center"
                  :class="answers[currentStep] === option 
                    ? 'border-blue-500 bg-blue-500' 
                    : 'border-slate-300 group-hover:border-blue-400'">
                  <div v-if="answers[currentStep] === option" class="w-2 h-2 bg-white rounded-full"></div>
                </div>
                <span class="text-slate-700 font-medium">{{ option }}</span>
              </div>
            </button>
          </div>

          <!-- Checkbox -->
          <div v-else-if="survey.questions[currentStep].type === 'checkbox'" class="space-y-3">
            <button
              v-for="(option, optIdx) in survey.questions[currentStep].options"
              :key="optIdx"
              @click="handleCheckbox(currentStep, optIdx)"
              class="w-full text-left p-4 rounded-xl border-2 transition-all group"
              :class="(answers[currentStep] || []).includes(option)
                ? 'border-blue-500 bg-blue-50'
                : 'border-slate-200 hover:border-blue-300 hover:bg-slate-50'"
            >
              <div class="flex items-center gap-3">
                <div class="flex-shrink-0 w-5 h-5 rounded border-2 flex items-center justify-center"
                  :class="(answers[currentStep] || []).includes(option)
                    ? 'border-blue-500 bg-blue-500'
                    : 'border-slate-300 group-hover:border-blue-400'">
                  <Check v-if="(answers[currentStep] || []).includes(option)" class="w-3 h-3 text-white" />
                </div>
                <span class="text-slate-700 font-medium">{{ option }}</span>
              </div>
            </button>
          </div>

          <!-- Text Input -->
          <div v-else-if="survey.questions[currentStep].type === 'text'">
            <textarea
              v-model="answers[currentStep]"
              rows="5"
              placeholder="Type your answer here..."
              class="w-full px-4 py-3 border-2 border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none resize-none text-slate-700"
            ></textarea>
          </div>

          <!-- Navigation Buttons -->
          <div class="flex items-center justify-between mt-8 pt-6 border-t border-slate-200">
            <button
              @click="prevQuestion"
              :disabled="currentStep === 0"
              class="flex items-center gap-2 px-4 py-2 text-slate-600 hover:text-slate-800 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            >
              <ArrowLeft class="w-4 h-4" />
              <span class="font-medium">Previous</span>
            </button>

            <button
              v-if="currentStep < survey.questions.length - 1"
              @click="nextQuestion"
              class="flex items-center gap-2 px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors"
            >
              <span>Next</span>
              <ChevronRight class="w-4 h-4" />
            </button>

            <button
              v-else
              @click="submitSurvey"
              :disabled="!canSubmit || isSubmitting"
              class="flex items-center gap-2 px-6 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Check class="w-4 h-4" />
              <span>{{ isSubmitting ? 'Submitting...' : 'Submit Survey' }}</span>
            </button>
          </div>
        </div>

        <!-- Login Prompt -->
        <div class="mt-6 text-center">
          <p class="text-slate-600">
            Have an account? 
            <button @click="goToLogin" class="text-blue-600 hover:text-blue-700 font-semibold underline">
              Login here
            </button>
          </p>
        </div>
      </div>
    </div>
  </div>
</template>