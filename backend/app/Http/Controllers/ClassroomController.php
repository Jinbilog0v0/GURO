<?php



namespace App\Http\Controllers;



use App\Models\AiGenerationLog;

use App\Models\Classroom;

use App\Models\ClassroomMember;
use App\Models\ClassroomAttendance;

use App\Models\ProgressLog;

use App\Models\RateLimitConfig;

use App\Models\StudentAcademicRecord;

use App\Models\User;

use App\Services\GeminiService;

use Illuminate\Http\Request;

use Illuminate\Support\Facades\Cache;

use Illuminate\Support\Str;



class ClassroomController extends Controller

{

    protected $geminiService;



    public function __construct(GeminiService $geminiService)

    {

        $this->geminiService = $geminiService;

    }



    private function getItemBankPath(): string

    {

        $primary = base_path('database/data/item_bank.json');

        if (file_exists($primary)) {

            return $primary;

        }



        return base_path('../frontend/Guro-Mobile/assets/item_bank.json');

    }



    private function isClassroomOwner(Classroom $classroom, User $user): bool

    {

        if (in_array($user->role, ['admin', 'developer'])) {

            return true;

        }



        return ((int) $classroom->teacher_user_id === (int) $user->id)

            || ($classroom->teacher_user_id === $user->user_id)

            || ($classroom->teacher_name === $user->name);

    }



    // GET /api/item-bank

    public function getItemBank(Request $request)

    {

        $classroomId = $request->query('classroomId');



        try {

            if ($classroomId) {

                $classroom = Classroom::where('classroom_id', strtoupper($classroomId))->first();

                if (! $classroom) {

                    return response()->json(['error' => 'Classroom not found.'], 404);

                }



                $data = Cache::remember('classroom_bank_'.strtoupper($classroomId), 3600, function () use ($classroom) {

                    $path = $this->getItemBankPath();

                    $globalBank = file_exists($path) ? (json_decode(file_get_contents($path), true) ?: []) : [];



                    if (! empty($classroom->custom_item_bank) && count((array) $classroom->custom_item_bank) > 0) {

                        return array_replace_recursive($globalBank, (array) $classroom->custom_item_bank);

                    }



                    return $globalBank;

                });



                return response()->json($data);

            }



            $data = Cache::remember('global_item_bank', 3600, function () {

                $path = $this->getItemBankPath();

                if (! file_exists($path)) {

                    return [];

                }



                return json_decode(file_get_contents($path), true) ?: [];

            });



            return response()->json($data);

        } catch (\Exception $e) {

            return response()->json(['error' => 'Failed to read item bank.'], 500);

        }

    }



    // POST /api/generate

    public function generateLesson(Request $request)

    {

        $request->validate([

            'subject' => 'required|string',

            'grade' => 'required_without:gradeLevel',

            'gradeLevel' => 'nullable',

            'topic' => 'required|string',

            'lessonText' => 'nullable|string',

            'competency' => 'nullable|string',

            'pdf' => 'nullable|string',

            'pptx' => 'nullable|string',

            'fileName' => 'nullable|string',

            'questionCount' => 'nullable|integer|min:5|max:30',

        ]);



        // ── Rate limit enforcement ────────────────────────────────────────────
        $user = $request->user('sanctum') ?? $request->user();
        $role = $user->role ?? 'teacher';

        if ($user) {
            $config = RateLimitConfig::where('role', $role)->where('is_enabled', true)->first();
            if ($config) {
                $since = now()->subMinutes($config->window_minutes);
                $usageCount = AiGenerationLog::where('user_id', $user->id)
                    ->where('generated_at', '>=', $since)
                    ->count();

                if ($usageCount >= $config->max_requests) {
                    $resetAt = AiGenerationLog::where('user_id', $user->id)
                        ->where('generated_at', '>=', $since)
                        ->oldest('generated_at')
                        ->value('generated_at');

                    $resetIn = $resetAt
                        ? (int) ceil(now()->diffInMinutes($resetAt->addMinutes($config->window_minutes), false))
                        : $config->window_minutes;

                    return response()->json([
                        'error' => "AI generation rate limit reached. You have used {$usageCount}/{$config->max_requests} requests in the last {$config->window_minutes} minutes.",
                        'limit' => $config->max_requests,
                        'window_minutes' => $config->window_minutes,
                        'used' => $usageCount,
                        'reset_in_minutes' => max(1, $resetIn),
                    ], 429);
                }
            }
        }
        // ─────────────────────────────────────────────────────────────────────



        $subject = $request->input('subject');

        $grade = (int) ($request->input('grade') ?? $request->input('gradeLevel', 4));

        $topic = $request->input('topic');

        $lessonText = $request->input('lessonText') ?? $request->input('competency');

        $pdf = $request->input('pdf');
        $pptx = $request->input('pptx');
        $fileName = $request->input('fileName');

        if ($pptx) {
            $binary = base64_decode($pptx);
            $slides = $this->extractTextFromPptx($binary);
            if (!empty($slides)) {
                $pptxText = "PowerPoint Presentation Slides (" . ($fileName ?: 'Lesson Slides') . "):\n\n" . implode("\n\n", $slides);
                $lessonText = $lessonText ? "{$lessonText}\n\n{$pptxText}" : $pptxText;
            }
        }

        $questionCount = (int) $request->input('questionCount', 15);



        try {

            if ($request->has('questionCount')) {

                $result = $this->geminiService->generateQuestions($subject, $grade, $topic, $lessonText, $pdf, $questionCount);

            } else {

                $result = $this->geminiService->generateQuestions($subject, $grade, $topic, $lessonText, $pdf);

            }



            // Log successful generation for rate tracking
            if ($user) {
                AiGenerationLog::create([
                    'user_id' => $user->id,
                    'role' => $role,
                ]);
            }

            return response()->json($result);

        } catch (\Exception $e) {

            return response()->json(['error' => 'Gemini generation failed: '.$e->getMessage()], 500);

        }

    }



    // POST /api/lesson/generate-image

    public function generateLessonImage(Request $request)

    {

        $request->validate([

            'prompt' => 'required|string',

            'subject' => 'nullable|string',

            'grade' => 'nullable|integer',

            'context' => 'nullable|string',

        ]);



        $prompt = $request->input('prompt');

        $subject = $request->input('subject', 'General');

        $grade = (int) $request->input('grade', 4);

        $context = $request->input('context', '');



        $url = \App\Services\GeminiService::resolveEducationalVisual('', $subject, $grade, $prompt, $context);



        return response()->json([

            'success' => true,

            'imageUrl' => $url,

            'prompt' => $prompt,

        ]);

    }



    // POST /api/save

    public function saveToItemBank(Request $request)

    {

        $request->validate([

            'subject' => 'required|string',

            'grade' => 'required',

            'topic' => 'required|string',

            'questions' => 'required|array',

            'studyContent' => 'nullable|array',

        ]);



        $subject = $request->input('subject');

        $grade = (string) $request->input('grade');

        $topic = $request->input('topic');

        $questions = $request->input('questions');

        $studyContent = $request->input('studyContent');



        try {

            $path = $this->getItemBankPath();

            $bank = [];

            if (file_exists($path)) {

                $bank = json_decode(file_get_contents($path), true) ?: [];

            }



            if (! isset($bank[$subject])) {

                $bank[$subject] = [];

            }

            if (! isset($bank[$subject][$grade])) {

                $bank[$subject][$grade] = [];

            }

            $bank[$subject][$grade][$topic] = [];



            // Grab a reference

            $topicNode = &$bank[$subject][$grade][$topic];



            if ($studyContent) {

                $topicNode['studyContent'] = $studyContent;

            }



            foreach ($questions as $q) {

                $difficulty = $q['difficulty'];

                $category = $q['category'];



                if (! isset($topicNode[$difficulty])) {

                    $topicNode[$difficulty] = [];

                }

                if (! isset($topicNode[$difficulty][$category])) {

                    $topicNode[$difficulty][$category] = [];

                }



                $type = $q['type'] ?? null;

                if (! $type || $type === 'multiple-choice') {

                    if (! empty($q['matchingPairs'])) {

                        $type = 'drag-drop-matching';

                    } elseif (str_contains($q['questionText'], '[[blank]]') || str_contains($q['questionText'], '____') || str_contains($q['questionText'], '______')) {

                        $type = 'fill-in-the-blank';

                    } elseif (isset($q['options']) && count($q['options']) === 2 && (($q['options'][0] === 'True' && $q['options'][1] === 'False') || ($q['options'][0] === 'False' && $q['options'][1] === 'True'))) {

                        $type = 'true-false';

                    } else {

                        $type = 'multiple-choice';

                    }

                }



                $topicNode[$difficulty][$category][] = [

                    'id' => $q['id'],

                    'questionText' => $q['questionText'],

                    'options' => $q['options'],

                    'correctAnswer' => $q['correctAnswer'],

                    'feedback' => $q['feedback'],

                    'type' => $type,

                    'matchingPairs' => $q['matchingPairs'] ?? null,

                    'imageUrl' => $q['imageUrl'] ?? null,

                ];

            }



            file_put_contents($path, json_encode($bank, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES));

            Cache::forget('global_item_bank');



            return response()->json(['success' => true, 'count' => count($questions)]);

        } catch (\Exception $e) {

            return response()->json(['error' => 'Failed to write updated questions to local item_bank.json database.'], 500);

        }

    }



    // GET /api/classroom/verify

    public function verifyCode(Request $request)

    {

        $code = trim((string) $request->query('code', ''));

        if (! $code) {

            return response()->json(['error' => 'Missing code parameter.'], 400);

        }



        $upperCode = strtoupper($code);

        $classroom = Classroom::where('classroom_id', $upperCode)->first();



        // 1. Try matching without dashes (e.g. MATG5NEWTON -> MAT-G5-NEWTON)

        if (! $classroom) {

            $cleanCode = str_replace('-', '', $upperCode);

            $classroom = Classroom::whereRaw("REPLACE(classroom_id, '-', '') = ?", [$cleanCode])->first();

        }



        // 2. Try suffix / partial code match (e.g. "NEWTON" or "URV" or "4RIZAL")

        if (! $classroom && strlen($upperCode) >= 3) {

            $classroom = Classroom::where('classroom_id', 'like', "%-{$upperCode}")

                ->orWhere('classroom_id', 'like', "%-{$upperCode}-%")

                ->first();

        }



        // 3. Try matching section name directly

        if (! $classroom && strlen($code) >= 2) {

            $classroom = Classroom::where('section_name', 'ilike', $code)->first();

        }



        if (! $classroom && ($upperCode === 'MATH4Q1' || str_replace('-', '', $upperCode) === 'MATH4Q1')) {

            $classroom = Classroom::where('grade_level', 4)

                ->where('subject', 'Mathematics')

                ->first();

        }



        if (! $classroom) {

            return response()->json(['error' => 'Classroom not found.'], 404);

        }



        if ($classroom->expires_at && $classroom->expires_at->isPast()) {

            return response()->json(['error' => 'Classroom invite code has expired. Pairing session is locked.'], 403);

        }



        return response()->json([

            'classroomId' => $classroom->classroom_id,

            'teacherName' => $classroom->teacher_name,

            'subject' => $classroom->subject,

            'gradeLevel' => $classroom->grade_level,

            'sectionName' => $classroom->section_name,

            'schoolYear' => $classroom->school_year ?? '2026-2027',

            'term' => $classroom->term ?? 'Quarter 1',

            'showQuizAnswers' => (bool) ($classroom->show_quiz_answers ?? true),

            'consultationHours' => $classroom->consultation_hours ?? 'Mon-Fri 8:00 AM - 4:00 PM',

            'customItemBank' => $classroom->custom_item_bank ?: (object) [],

            'expiresAt' => $classroom->expires_at ? $classroom->expires_at->toIso8601String() : null,

        ]);

    }



    // GET /api/classroom/active-subjects

    public function getActiveSubjects(Request $request)

    {

        $classroomId = $request->query('classroomId');

        if (! $classroomId) {

            return response()->json(['subjects' => ['Mathematics', 'English']]);

        }



        $classroom = Classroom::where('classroom_id', strtoupper($classroomId))->first();

        if (! $classroom) {

            return response()->json(['error' => 'Classroom not found.'], 404);

        }



        $teacherId = $classroom->teacher_user_id;

        $teacherName = $classroom->teacher_name;

        $gradeLevel = (int) $classroom->grade_level;



        // Query all subjects associated with this teacher for this grade level

        $subjects = Classroom::where('grade_level', $gradeLevel)

            ->where(function ($q) use ($teacherId, $teacherName) {

                if ($teacherId) {

                    $q->where('teacher_user_id', $teacherId);

                }

                if ($teacherName) {

                    $q->orWhere('teacher_name', $teacherName);

                }

            })

            ->pluck('subject')

            ->filter()

            ->unique()

            ->values()

            ->toArray();



        // If no subjects found from other classrooms, use this classroom's primary subject

        if (empty($subjects) && ! empty($classroom->subject)) {

            $subjects = [$classroom->subject];

        }



        // Also check global item bank for subjects available at this grade level
        $globalPath = $this->getItemBankPath();
        if (file_exists($globalPath)) {
            $globalBank = json_decode(file_get_contents($globalPath), true) ?: [];
            if (is_array($globalBank)) {
                foreach ($globalBank as $globalSubj => $gradeData) {
                    if ($globalSubj === '__deactivated_subjects') {
                        continue;
                    }
                    if (is_array($gradeData) && isset($gradeData[(string) $gradeLevel]) && ! empty($gradeData[(string) $gradeLevel])) {
                        if (! in_array($globalSubj, $subjects)) {
                            $subjects[] = $globalSubj;
                        }
                    }
                }
            }
        }

        // Also check if custom_item_bank has custom subjects defined for this grade level
        if (! empty($classroom->custom_item_bank) && is_array($classroom->custom_item_bank)) {
            foreach ($classroom->custom_item_bank as $bankSubj => $gradeData) {
                if ($bankSubj === '__deactivated_subjects') {
                    continue;
                }
                if (is_array($gradeData) && isset($gradeData[(string) $gradeLevel])) {
                    if (! in_array($bankSubj, $subjects)) {
                        $subjects[] = $bankSubj;
                    }
                }
            }
        }



        if (empty($subjects)) {

            $subjects = [$classroom->subject ?: 'Mathematics'];

        }



        $allSubjects = array_values(array_unique($subjects));

        $deactivated = $classroom->custom_item_bank['__deactivated_subjects'] ?? [];

        if (! empty($deactivated) && is_array($deactivated)) {

            $allSubjects = array_values(array_diff($allSubjects, $deactivated));

        }



        return response()->json([

            'subjects' => $allSubjects,

            'deactivatedSubjects' => $deactivated,

        ]);

    }



    // GET /api/classroom/my-classrooms

    public function getMyClassrooms(Request $request)

    {

        $user = $request->user();

        if (! $user) {

            return response()->json(['error' => 'Unauthenticated.'], 401);

        }



        $classrooms = Classroom::where(function ($q) use ($user) {

            $q->where('teacher_user_id', $user->id)

                ->when(is_numeric($user->user_id), fn ($sub) => $sub->orWhere('teacher_user_id', $user->user_id))

                ->orWhere('teacher_name', $user->name);

        })

            ->orderBy('created_at', 'desc')

            ->get()

            ->map(function ($c) {

                return [

                    'id' => $c->classroom_id,

                    'classroomId' => $c->classroom_id,

                    'teacherName' => $c->teacher_name,

                    'subject' => $c->subject,

                    'gradeLevel' => $c->grade_level,

                    'sectionName' => $c->section_name,

                    'schoolYear' => $c->school_year ?? '2026-2027',

                    'term' => $c->term ?? 'Quarter 1',

                    'showQuizAnswers' => (bool) ($c->show_quiz_answers ?? true),

                    'consultationHours' => $c->consultation_hours ?? 'Mon-Fri 8:00 AM - 4:00 PM',

                    'customItemBank' => $c->custom_item_bank ?: (object) [],

                    'expiresAt' => $c->expires_at ? ($c->expires_at instanceof \DateTimeInterface ? $c->expires_at->toIso8601String() : date('c', strtotime($c->expires_at))) : null,

                    'createdAt' => $c->created_at ? ($c->created_at instanceof \DateTimeInterface ? $c->created_at->toIso8601String() : date('c', strtotime($c->created_at))) : null,

                ];

            });



        return response()->json(['classrooms' => $classrooms]);

    }



    // POST /api/classroom/create

    public function createClassroom(Request $request)

    {

        $request->validate([

            'teacherName' => 'required|string',

            'subject' => 'required|string',

            'gradeLevel' => 'required',

            'sectionName' => 'nullable|string',

            'section_name' => 'nullable|string',

            'schoolYear' => 'nullable|string',

            'term' => 'nullable|string',

            'duration' => 'nullable|integer',

        ]);



        $user = $request->user();

        $status = $user ? ($user->fresh()->verification_status ?? 'approved') : 'approved';

        if ($user && $user->role === 'teacher' && $status !== 'approved') {

            return response()->json([

                'error' => 'Account verification required before creating live classrooms. Your application is currently '.$status.' administrator review.',

                'verification_status' => $status,

                'rejection_reason' => $user->fresh()->rejection_reason,

            ], 403);

        }



        $teacherName = trim($request->input('teacherName'));

        $subject = trim($request->input('subject'));

        $gradeLevel = $request->input('gradeLevel');

        $sectionName = trim($request->input('sectionName', $request->input('section_name', '')));

        $schoolYear = trim($request->input('schoolYear', '2026-2027'));

        $term = trim($request->input('term', 'Quarter 1'));

        $duration = $request->input('duration'); // In minutes



        // Generate invite code

        $subjectPrefix = strtoupper(substr($subject, 0, 3));

        if ($sectionName !== '') {

            $sectionSlug = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', $sectionName));

            if (strlen($sectionSlug) > 8) {

                $sectionSlug = substr($sectionSlug, 0, 8);

            }

            if (strlen($sectionSlug) >= 2) {

                $baseCode = "{$subjectPrefix}-G{$gradeLevel}-{$sectionSlug}";

                $classroomId = $baseCode;

                while (Classroom::where('classroom_id', $classroomId)->exists()) {

                    $classroomId = "{$baseCode}-".strtoupper(Str::random(3));

                }

            } else {

                $randomSuffix = strtoupper(Str::random(3));

                $classroomId = "{$subjectPrefix}-G{$gradeLevel}-{$randomSuffix}";

            }

        } else {

            $randomSuffix = strtoupper(Str::random(3));

            $classroomId = "{$subjectPrefix}-G{$gradeLevel}-{$randomSuffix}";

        }



        $expiresAt = null;

        if ($duration && (int) $duration > 0) {

            $expiresAt = now()->addMinutes((int) $duration);

        }



        $classroom = Classroom::create([

            'classroom_id' => $classroomId,

            'teacher_user_id' => $request->user()->id,

            'teacher_name' => $teacherName,

            'subject' => $subject,

            'grade_level' => (int) $gradeLevel,

            'section_name' => $sectionName ?: null,

            'school_year' => $schoolYear ?: '2026-2027',

            'term' => $term ?: 'Quarter 1',

            'custom_item_bank' => (object) [],

            'expires_at' => $expiresAt,

        ]);



        return response()->json([

            'classroomId' => $classroom->classroom_id,

            'teacherName' => $classroom->teacher_name,

            'subject' => $classroom->subject,

            'gradeLevel' => $classroom->grade_level,

            'sectionName' => $classroom->section_name,

            'schoolYear' => $classroom->school_year,

            'term' => $classroom->term,

            'customItemBank' => $classroom->custom_item_bank,

            'expiresAt' => $classroom->expires_at ? $classroom->expires_at->toIso8601String() : null,

        ]);

    }



    // POST /api/classroom/lock

    public function lockClassroom(Request $request)

    {

        $classroomId = $request->input('classroomId');

        if (! $classroomId) {

            return response()->json(['error' => 'Missing classroomId.'], 400);

        }



        $classroom = Classroom::where('classroom_id', strtoupper($classroomId))->first();

        if (! $classroom) {

            return response()->json(['error' => 'Classroom not found.'], 404);

        }



        if (! $this->isClassroomOwner($classroom, $request->user())) {

            return response()->json(['error' => 'Forbidden.'], 403);

        }



        $classroom->expires_at = now();

        $classroom->save();



        return response()->json([

            'success' => true,

            'classroomId' => $classroom->classroom_id,

            'expiresAt' => $classroom->expires_at->toIso8601String(),

        ]);

    }



    // POST /api/classroom/toggle-subject

    public function toggleSubject(Request $request)

    {

        $request->validate([

            'classroomId' => 'required|string',

            'subject' => 'required|string',

            'active' => 'required|boolean',

        ]);



        $classroomId = strtoupper(trim($request->input('classroomId')));

        $subject = trim($request->input('subject'));

        $active = (bool) $request->input('active');



        $classroom = Classroom::where('classroom_id', $classroomId)->first();

        if (! $classroom) {

            return response()->json(['error' => 'Classroom not found.'], 404);

        }



        $bank = $classroom->custom_item_bank ?? [];

        if (! is_array($bank)) {

            $bank = [];

        }

        $deactivated = $bank['__deactivated_subjects'] ?? [];

        if (! is_array($deactivated)) {

            $deactivated = [];

        }



        if ($active) {

            $deactivated = array_values(array_diff($deactivated, [$subject]));

        } else {

            if (! in_array($subject, $deactivated)) {

                $deactivated[] = $subject;

            }

        }



        $bank['__deactivated_subjects'] = $deactivated;

        $classroom->custom_item_bank = $bank;

        $classroom->save();



        return response()->json([

            'success' => true,

            'classroomId' => $classroomId,

            'deactivatedSubjects' => $deactivated,

            'subject' => $subject,

            'isActive' => $active,

        ]);

    }



    // POST /api/classroom/toggle-answers

    public function toggleQuizAnswers(Request $request)

    {

        $request->validate([

            'classroomId' => 'required|string',

            'showQuizAnswers' => 'required|boolean',

        ]);



        $classroom = Classroom::where('classroom_id', strtoupper($request->input('classroomId')))->first();

        if (! $classroom) {

            return response()->json(['error' => 'Classroom not found.'], 404);

        }



        if (! $this->isClassroomOwner($classroom, $request->user())) {

            return response()->json(['error' => 'Forbidden.'], 403);

        }



        $classroom->show_quiz_answers = $request->boolean('showQuizAnswers');

        $classroom->save();



        return response()->json([

            'success' => true,

            'classroomId' => $classroom->classroom_id,

            'showQuizAnswers' => (bool) $classroom->show_quiz_answers,

        ]);

    }



    // POST /api/classroom/update-schedule

    public function updateConsultationSchedule(Request $request)

    {

        $request->validate([

            'classroomId' => 'required|string',

            'consultationHours' => 'required|string|max:255',

        ]);



        $classroom = Classroom::where('classroom_id', strtoupper($request->input('classroomId')))->first();

        if (! $classroom) {

            return response()->json(['error' => 'Classroom not found.'], 404);

        }



        if (! $this->isClassroomOwner($classroom, $request->user())) {

            return response()->json(['error' => 'Forbidden.'], 403);

        }



        $classroom->consultation_hours = trim($request->input('consultationHours'));

        $classroom->save();



        return response()->json([

            'success' => true,

            'classroomId' => $classroom->classroom_id,

            'consultationHours' => $classroom->consultation_hours,

        ]);

    }



    // POST /api/classroom/claim

    public function claimTemplateBank(Request $request)

    {

        $classroomId = $request->input('classroomId');

        if (! $classroomId) {

            return response()->json(['error' => 'Missing classroomId.'], 400);

        }



        $path = $this->getItemBankPath();

        if (! file_exists($path)) {

            return response()->json(['error' => 'Global item bank templates not found.'], 500);

        }



        $globalBank = json_decode(file_get_contents($path), true) ?: [];



        $classroom = Classroom::where('classroom_id', strtoupper($classroomId))->first();

        if (! $classroom) {

            return response()->json(['error' => 'Classroom not found.'], 404);

        }



        if (! $this->isClassroomOwner($classroom, $request->user())) {

            return response()->json(['error' => 'Forbidden.'], 403);

        }



        $selections = $request->input('selections');

        if ($selections && is_array($selections)) {

            $bank = $classroom->custom_item_bank ?: [];

            foreach ($selections as $sel) {

                $subj = $sel['subject'] ?? null;

                $grd = (string) ($sel['grade'] ?? '');

                $top = $sel['topic'] ?? null;



                if ($subj && $grd && $top) {

                    if (! empty($sel['questions']) && is_array($sel['questions'])) {

                        // Custom lesson with questions passed in selection

                        if (! isset($bank[$subj])) {

                            $bank[$subj] = [];

                        }

                        if (! isset($bank[$subj][$grd])) {

                            $bank[$subj][$grd] = [];

                        }



                        $topicNode = [];

                        if (! empty($sel['studyContent']) && is_array($sel['studyContent'])) {

                            $topicNode['studyContent'] = $sel['studyContent'];

                        }



                        foreach ($sel['questions'] as $q) {

                            $difficulty = $q['difficulty'] ?? 'Average';

                            $category = $q['category'] ?? 'General';



                            if (! isset($topicNode[$difficulty])) {

                                $topicNode[$difficulty] = [];

                            }

                            if (! isset($topicNode[$difficulty][$category])) {

                                $topicNode[$difficulty][$category] = [];

                            }



                            $type = $q['type'] ?? 'multiple-choice';

                            $topicNode[$difficulty][$category][] = [

                                'id' => $q['id'] ?? uniqid('Q-'),

                                'questionText' => $q['questionText'] ?? '',

                                'options' => $q['options'] ?? [],

                                'correctAnswer' => $q['correctAnswer'] ?? '',

                                'feedback' => $q['feedback'] ?? null,

                                'type' => $type,

                                'matchingPairs' => $q['matchingPairs'] ?? null,

                                'imageUrl' => $q['imageUrl'] ?? null,

                            ];

                        }

                        $bank[$subj][$grd][$top] = $topicNode;

                    } elseif (isset($globalBank[$subj][$grd][$top])) {

                        if (! isset($bank[$subj])) {

                            $bank[$subj] = [];

                        }

                        if (! isset($bank[$subj][$grd])) {

                            $bank[$subj][$grd] = [];

                        }

                        $bank[$subj][$grd][$top] = $globalBank[$subj][$grd][$top];

                    }

                }

            }

            $classroom->custom_item_bank = $bank;

        } else {

            $classroom->custom_item_bank = $globalBank;

        }



        $classroom->save();

        Cache::forget('classroom_bank_'.strtoupper($classroomId));



        return response()->json(['success' => true, 'customItemBank' => $classroom->custom_item_bank]);

    }



    // POST /api/classroom/update-lesson

    public function updateClassroomLesson(Request $request)

    {

        $request->validate([

            'classroomId' => 'required|string',

            'subject' => 'required|string',

            'grade' => 'required',

            'topic' => 'required|string',

            'questions' => 'required|array',

            'studyContent' => 'nullable|array',

        ]);



        $classroomId = $request->input('classroomId');

        $subject = $request->input('subject');

        $grade = (string) $request->input('grade');

        $topic = $request->input('topic');

        $questions = $request->input('questions');

        $studyContent = $request->input('studyContent');



        $classroom = Classroom::where('classroom_id', strtoupper($classroomId))->first();

        if (! $classroom) {

            return response()->json(['error' => 'Classroom not found.'], 404);

        }



        if (! $this->isClassroomOwner($classroom, $request->user())) {

            return response()->json(['error' => 'Forbidden.'], 403);

        }



        $bank = $classroom->custom_item_bank ?: [];

        if (empty($bank)) {

            $path = $this->getItemBankPath();

            if (file_exists($path)) {

                $bank = json_decode(file_get_contents($path), true) ?: [];

            }

        }



        // Capture existing orderIndex if it exists

        $existingOrderIndex = null;

        if (isset($bank[$subject][$grade][$topic]['studyContent']['orderIndex'])) {

            $existingOrderIndex = $bank[$subject][$grade][$topic]['studyContent']['orderIndex'];

        }



        // Find max orderIndex across all existing topics

        $maxOrderIndex = 0;

        foreach ($bank as $subjKey => $grades) {

            if (! is_array($grades)) {

                continue;

            }

            foreach ($grades as $gradeKey => $topics) {

                if (! is_array($topics)) {

                    continue;

                }

                foreach ($topics as $topicKey => $topicData) {

                    if (isset($topicData['studyContent']['orderIndex'])) {

                        $maxOrderIndex = max($maxOrderIndex, (int) $topicData['studyContent']['orderIndex']);

                    }

                }

            }

        }



        $newOrderIndex = $existingOrderIndex !== null ? $existingOrderIndex : ($maxOrderIndex + 1);



        if (! isset($bank[$subject])) {

            $bank[$subject] = [];

        }

        if (! isset($bank[$subject][$grade])) {

            $bank[$subject][$grade] = [];

        }

        $bank[$subject][$grade][$topic] = [];



        $topicNode = &$bank[$subject][$grade][$topic];



        if ($studyContent) {

            $topicNode['studyContent'] = $studyContent;

        } else {

            $topicNode['studyContent'] = [];

        }

        $topicNode['studyContent']['orderIndex'] = $newOrderIndex;



        foreach ($questions as $q) {

            $difficulty = $q['difficulty'] ?? 'Average';

            $category = $q['category'] ?? 'Figures of Speech';



            if (! isset($topicNode[$difficulty])) {

                $topicNode[$difficulty] = [];

            }

            if (! isset($topicNode[$difficulty][$category])) {

                $topicNode[$difficulty][$category] = [];

            }



            $qText = $q['questionText'] ?? $q['question'] ?? '';

            $cAnswer = $q['correctAnswer'] ?? $q['answer'] ?? '';

            $feedback = $q['feedback'] ?? $q['explanation'] ?? null;



            $type = $q['type'] ?? null;

            if (! $type || $type === 'multiple-choice') {

                if (! empty($q['matchingPairs'])) {

                    $type = 'drag-drop-matching';

                } elseif (str_contains($qText, '[[blank]]') || str_contains($qText, '____') || str_contains($qText, '______')) {

                    $type = 'fill-in-the-blank';

                } elseif (isset($q['options']) && count($q['options']) === 2 && (($q['options'][0] === 'True' && $q['options'][1] === 'False') || ($q['options'][0] === 'False' && $q['options'][1] === 'True'))) {

                    $type = 'true-false';

                } else {

                    $type = 'multiple-choice';

                }

            }



            $topicNode[$difficulty][$category][] = [

                'id' => $q['id'] ?? uniqid('Q-'),

                'questionText' => $qText,

                'question' => $qText,

                'options' => $q['options'] ?? [],

                'correctAnswer' => $cAnswer,

                'answer' => $cAnswer,

                'feedback' => $feedback,

                'explanation' => is_array($feedback) ? ($feedback['en'] ?? '') : (string) $feedback,

                'type' => $type,

                'matchingPairs' => $q['matchingPairs'] ?? null,

                'imageUrl' => $q['imageUrl'] ?? null,

            ];

        }



        $bank[$subject][$grade][$topic] = $topicNode;



        $classroom->custom_item_bank = $bank;

        $classroom->save();



        // Bust cache

        Cache::forget('classroom_bank_'.strtoupper($classroomId));



        return response()->json([

            'success' => true,

            'classroomId' => $classroom->classroom_id,

            'topic' => $topic,

            'customItemBank' => $classroom->custom_item_bank,

        ]);

    }



    // POST /api/classroom/delete-lesson

    public function deleteClassroomLesson(Request $request)

    {

        $request->validate([

            'classroomId' => 'required|string',

            'subject' => 'required|string',

            'grade' => 'required',

            'topic' => 'required|string',

        ]);



        $classroomId = $request->input('classroomId');

        $subject = $request->input('subject');

        $grade = (string) $request->input('grade');

        $topic = $request->input('topic');



        $classroom = Classroom::where('classroom_id', strtoupper($classroomId))->first();

        if (! $classroom) {

            return response()->json(['error' => 'Classroom not found.'], 404);

        }



        if (! $this->isClassroomOwner($classroom, $request->user())) {

            return response()->json(['error' => 'Forbidden.'], 403);

        }



        $bank = $classroom->custom_item_bank ?: [];

        if (isset($bank[$subject][$grade][$topic])) {

            unset($bank[$subject][$grade][$topic]);



            // Clean up empty arrays to keep it clean

            if (empty($bank[$subject][$grade])) {

                unset($bank[$subject][$grade]);

            }

            if (empty($bank[$subject])) {

                unset($bank[$subject]);

            }



            $classroom->custom_item_bank = $bank;

            $classroom->save();

            Cache::forget('classroom_bank_'.strtoupper($classroomId));

        }



        return response()->json(['success' => true, 'customItemBank' => $classroom->custom_item_bank]);

    }



    public function pairStudent(Request $request)

    {

        $request->validate([

            'studentId' => 'required|string',

            'classroomId' => 'required|string',

            'gradeLevel' => 'nullable|integer',

        ]);



        $studentId = trim((string) $request->input('studentId'));

        $rawClassCode = strtoupper(trim((string) $request->input('classroomId')));

        $studentGrade = $request->input('gradeLevel');



        $classroom = Classroom::where('classroom_id', $rawClassCode)->first();

        if (! $classroom) {

            $cleanCode = str_replace('-', '', $rawClassCode);

            $classroom = Classroom::whereRaw("REPLACE(classroom_id, '-', '') = ?", [$cleanCode])->first();

        }

        if (! $classroom && strlen($rawClassCode) >= 3) {

            $classroom = Classroom::where('classroom_id', 'like', "%-{$rawClassCode}")

                ->orWhere('classroom_id', 'like', "%-{$rawClassCode}-%")

                ->first();

        }

        if (! $classroom && strlen($rawClassCode) >= 2) {

            $classroom = Classroom::where('section_name', 'ilike', $rawClassCode)->first();

        }



        if (! $classroom && ($rawClassCode === 'MATH4Q1' || str_replace('-', '', $rawClassCode) === 'MATH4Q1')) {

            $classroom = Classroom::where('grade_level', 4)

                ->where('subject', 'Mathematics')

                ->first();

        }



        if (! $classroom) {

            return response()->json(['error' => 'Classroom not found.'], 404);

        }



        $classroomId = $classroom->classroom_id;



        if (! $studentGrade) {

            $latestLog = ProgressLog::where('student_id', $studentId)->latest('timestamp')->first();

            if ($latestLog && $latestLog->grade_level) {

                $studentGrade = (int) $latestLog->grade_level;

            }

        }



        if ($studentGrade && (int) $studentGrade !== (int) $classroom->grade_level) {

            return response()->json([

                'error' => "Grade mismatch. This classroom is strictly for Grade {$classroom->grade_level} students only.",

            ], 422);

        }



        // Register student to classroom

        $member = ClassroomMember::firstOrCreate(

            [

                'classroom_id' => $classroomId,

                'student_id' => $studentId,

            ],

            [

                'section_name' => $classroom->section_name,

            ]

        );



        if ($classroom->section_name && $member->section_name !== $classroom->section_name) {

            $member->section_name = $classroom->section_name;

            $member->save();

        }



        // Also update the student user's classroom_id column if the user exists

        $studentUser = User::where('user_id', $studentId)->first();

        if ($studentUser) {

            $studentUser->classroom_id = $classroomId;

            $studentUser->save();

        }



        return response()->json([

            'success' => true,

            'member' => $member,

            'classroom' => [

                'classroomId' => $classroom->classroom_id,

                'teacherName' => $classroom->teacher_name,

                'subject' => $classroom->subject,

                'gradeLevel' => $classroom->grade_level,

                'sectionName' => $classroom->section_name,

            ],

        ]);

    }



    public function getClassroomMembers(Request $request)

    {

        $classroomId = $request->query('classroomId');

        if (! $classroomId) {

            return response()->json(['error' => 'Missing classroomId parameter.'], 400);

        }



        $classroom = Classroom::where('classroom_id', strtoupper($classroomId))->first();

        if (! $classroom) {

            return response()->json(['error' => 'Classroom not found.'], 404);

        }



        // Only the owner teacher (or admin/developer) can fetch members

        if (! $this->isClassroomOwner($classroom, $request->user())) {

            return response()->json(['error' => 'Forbidden.'], 403);

        }



        $members = ClassroomMember::where('classroom_id', strtoupper($classroomId))
            ->orderBy('student_id', 'asc')
            ->get();

        $studentIds = $members->pluck('student_id')->toArray();
        $studentUsers = User::whereIn('user_id', $studentIds)->get()->keyBy('user_id');

        $result = $members->map(function ($m) use ($classroom, $studentUsers) {
            $u = $studentUsers->get($m->student_id);

            return [
                'studentId' => $m->student_id,
                'name' => $u ? $u->name : $m->student_id,
                'firstName' => $u ? $u->first_name : null,
                'lastName' => $u ? $u->last_name : null,
                'middleName' => $u ? $u->middle_name : null,
                'gender' => $m->gender ?: ($u ? $u->gender : null),
                'lrn' => $m->lrn ?: ($u ? $u->lrn : null),
                'parentAccessToken' => $u ? $u->parent_access_token : null,
                'sectionName' => $m->section_name ?? $classroom->section_name,
                'status' => $m->status ?? 'enrolled',
                'promotedToGrade' => $m->promoted_to_grade,
                'finalAverage' => $m->final_average,
                'promotedAt' => $m->promoted_at ? $m->promoted_at->toIso8601String() : null,
                'joinedAt' => $m->created_at ? $m->created_at->toIso8601String() : null,
            ];
        });

        return response()->json($result);
    }

    public function createStudent(Request $request)
    {
        $teacher = $request->user();
        if (! $teacher || ! in_array($teacher->role, ['teacher', 'admin', 'developer'])) {
            return response()->json(['error' => 'Unauthorized. Only teachers and admins can create student accounts.'], 403);
        }

        $request->validate([
            'classroomId' => 'required|string',
            'lrn' => ['required', 'string', 'regex:/^[0-9]{12}$/'],
            'first_name' => 'required|string',
            'last_name' => 'required|string',
            'middle_name' => 'nullable|string',
            'gender' => 'nullable|string',
            'password' => ['nullable', 'string', 'min:6'],
        ], [
            'lrn.regex' => 'DepEd LRN must be exactly 12 digits.',
        ]);

        $classroomId = strtoupper(trim((string) $request->input('classroomId')));
        $classroom = Classroom::where('classroom_id', $classroomId)->first();
        if (! $classroom) {
            return response()->json(['error' => 'Classroom not found.'], 404);
        }

        if (! $this->isClassroomOwner($classroom, $teacher)) {
            return response()->json(['error' => 'Forbidden. You do not own this classroom.'], 403);
        }

        $lrn = trim((string) $request->input('lrn'));
        $firstName = trim((string) $request->input('first_name'));
        $middleName = trim((string) $request->input('middle_name', ''));
        $lastName = trim((string) $request->input('last_name'));
        $gender = ucfirst(strtolower(trim((string) $request->input('gender', 'Male'))));
        $rawPassword = $request->input('password') ?: 'Guro2026!';

        // Check if student with this LRN already exists
        $existingByLrn = User::where('lrn', $lrn)->first();
        if ($existingByLrn) {
            $alreadyMember = ClassroomMember::where('classroom_id', $classroomId)
                ->where('student_id', $existingByLrn->user_id)
                ->first();
            if ($alreadyMember) {
                return response()->json(['error' => "Student with LRN {$lrn} is already enrolled in this classroom."], 409);
            }

            ClassroomMember::create([
                'classroom_id' => $classroomId,
                'student_id' => $existingByLrn->user_id,
                'lrn' => $lrn,
                'gender' => $gender,
                'section_name' => $classroom->section_name,
                'status' => 'enrolled',
            ]);
            $existingByLrn->classroom_id = $classroomId;
            $existingByLrn->save();

            return response()->json([
                'success' => true,
                'message' => "Existing student ({$existingByLrn->name}) enrolled into section {$classroom->section_name}.",
                'student' => [
                    'studentId' => $existingByLrn->user_id,
                    'name' => $existingByLrn->name,
                    'lrn' => $lrn,
                    'gender' => $gender,
                    'parentAccessToken' => $existingByLrn->parent_access_token,
                    'temporaryPassword' => null,
                ],
            ]);
        }

        $fullName = trim($firstName . ($middleName !== '' ? ' ' . $middleName : '') . ' ' . $lastName);
        $displayFullName = $classroom->section_name ? "{$fullName} ({$classroom->section_name})" : $fullName;

        $studentUserId = 'LRN-' . $lrn;
        if (User::where('user_id', $studentUserId)->exists()) {
            $studentUserId .= '-' . strtoupper(\Illuminate\Support\Str::random(3));
        }

        $normalized = strtoupper(preg_replace('/\s+/', '-', trim($studentUserId)));
        $salt = 'GURO_PARENT_SALT';
        $combined = $normalized . $salt;
        $sum = 0;
        $len = strlen($combined);
        for ($i = 0; $i < $len; $i++) {
            $sum += ord($combined[$i]) * ($i + 1);
        }
        $accessCode = (string) (100000 + ($sum % 900000));

        $studentEmail = strtolower("lrn{$lrn}@student.guro.local");
        if (User::where('email', $studentEmail)->exists()) {
            $studentEmail = strtolower("lrn{$lrn}." . \Illuminate\Support\Str::random(4) . "@student.guro.local");
        }

        $saltPass = bin2hex(random_bytes(16));
        $hashPass = hash_pbkdf2('sha512', $rawPassword, $saltPass, 1000, 64);
        $passwordHash = "{$saltPass}:{$hashPass}";

        $student = User::create([
            'user_id' => $studentUserId,
            'lrn' => $lrn,
            'email' => $studentEmail,
            'password_hash' => $passwordHash,
            'name' => $displayFullName,
            'first_name' => $firstName,
            'middle_name' => $middleName !== '' ? $middleName : null,
            'last_name' => $lastName,
            'gender' => $gender,
            'role' => 'student',
            'classroom_id' => $classroomId,
            'parent_access_token' => $accessCode,
            'verification_status' => 'approved',
        ]);

        ClassroomMember::create([
            'classroom_id' => $classroomId,
            'student_id' => $studentUserId,
            'lrn' => $lrn,
            'gender' => $gender,
            'section_name' => $classroom->section_name,
            'status' => 'enrolled',
        ]);

        return response()->json([
            'success' => true,
            'message' => "Student {$fullName} created and enrolled successfully.",
            'student' => [
                'studentId' => $student->user_id,
                'name' => $student->name,
                'firstName' => $student->first_name,
                'lastName' => $student->last_name,
                'middleName' => $student->middle_name,
                'lrn' => $lrn,
                'gender' => $gender,
                'email' => $student->email,
                'temporaryPassword' => $rawPassword,
                'parentAccessToken' => $student->parent_access_token,
                'sectionName' => $classroom->section_name,
            ],
        ]);


    }



    // GET /api/classroom/attendance
    public function getAttendance(Request $request)
    {
        $classroomId = strtoupper(trim((string) $request->query('classroomId')));
        if (! $classroomId) {
            return response()->json(['error' => 'Missing classroomId parameter.'], 400);
        }

        $classroom = Classroom::where('classroom_id', $classroomId)->first();
        if (! $classroom) {
            return response()->json(['error' => 'Classroom not found.'], 404);
        }

        if (! $this->isClassroomOwner($classroom, $request->user())) {
            return response()->json(['error' => 'Forbidden.'], 403);
        }

        $date = $request->query('date') ?: now()->format('Y-m-d');

        $members = ClassroomMember::where('classroom_id', $classroomId)
            ->orderBy('student_id', 'asc')
            ->get();

        $studentIds = $members->pluck('student_id')->toArray();
        $studentUsers = User::whereIn('user_id', $studentIds)->get()->keyBy('user_id');

        $attendances = ClassroomAttendance::where('classroom_id', $classroomId)
            ->whereDate('attendance_date', $date)
            ->get()
            ->keyBy('student_id');

        $records = $members->map(function ($m) use ($attendances, $studentUsers) {
            $att = $attendances->get($m->student_id);
            $u = $studentUsers->get($m->student_id);

            return [
                'studentId' => $m->student_id,
                'name' => $u ? $u->name : $m->student_id,
                'lrn' => $m->lrn ?: ($u ? $u->lrn : null),
                'gender' => $m->gender ?: ($u ? $u->gender : 'Male'),
                'status' => $att ? $att->status : 'present', // defaults to present if not marked
                'isRecorded' => (bool) $att,
                'remarks' => $att ? $att->remarks : null,
            ];
        });

        $counts = [
            'total' => $records->count(),
            'present' => $records->where('status', 'present')->count(),
            'late' => $records->where('status', 'late')->count(),
            'absent' => $records->where('status', 'absent')->count(),
            'excused' => $records->where('status', 'excused')->count(),
        ];

        return response()->json([
            'success' => true,
            'date' => $date,
            'classroomId' => $classroomId,
            'sectionName' => $classroom->section_name,
            'counts' => $counts,
            'records' => $records,
        ]);
    }

    // POST /api/classroom/attendance/batch
    public function batchRecordAttendance(Request $request)
    {
        $request->validate([
            'classroomId' => 'required|string',
            'date' => 'required|date',
            'records' => 'required|array',
            'records.*.studentId' => 'required|string',
            'records.*.status' => 'required|in:present,late,absent,excused',
            'records.*.remarks' => 'nullable|string',
        ]);

        $classroomId = strtoupper(trim((string) $request->input('classroomId')));
        $classroom = Classroom::where('classroom_id', $classroomId)->first();
        if (! $classroom) {
            return response()->json(['error' => 'Classroom not found.'], 404);
        }

        if (! $this->isClassroomOwner($classroom, $request->user())) {
            return response()->json(['error' => 'Forbidden.'], 403);
        }

        $date = $request->input('date');
        $records = $request->input('records');
        $userId = $request->user()->user_id ?? (string) $request->user()->id;

        DB::beginTransaction();
        try {
            foreach ($records as $r) {
                ClassroomAttendance::updateOrCreate(
                    [
                        'classroom_id' => $classroomId,
                        'student_id' => $r['studentId'],
                        'attendance_date' => $date,
                    ],
                    [
                        'status' => $r['status'],
                        'remarks' => $r['remarks'] ?? null,
                        'recorded_by_user_id' => $userId,
                    ]
                );
            }
            DB::commit();

            return response()->json([
                'success' => true,
                'message' => 'Attendance recorded successfully.',
                'savedCount' => count($records),
            ]);
        } catch (\Exception $e) {
            DB::rollBack();

            return response()->json(['error' => 'Failed to save attendance: ' . $e->getMessage()], 500);
        }
    }

    // GET /api/classroom/attendance/summary
    public function getAttendanceSummary(Request $request)
    {
        $classroomId = strtoupper(trim((string) $request->query('classroomId')));
        if (! $classroomId) {
            return response()->json(['error' => 'Missing classroomId parameter.'], 400);
        }

        $classroom = Classroom::where('classroom_id', $classroomId)->first();
        if (! $classroom) {
            return response()->json(['error' => 'Classroom not found.'], 404);
        }

        if (! $this->isClassroomOwner($classroom, $request->user())) {
            return response()->json(['error' => 'Forbidden.'], 403);
        }

        $month = $request->query('month') ?: now()->format('Y-m');

        $attendances = ClassroomAttendance::where('classroom_id', $classroomId)
            ->where('attendance_date', 'like', "{$month}%")
            ->get();

        $uniqueDays = $attendances->pluck('attendance_date')->unique()->count();

        $members = ClassroomMember::where('classroom_id', $classroomId)->get();
        $studentIds = $members->pluck('student_id')->toArray();
        $studentUsers = User::whereIn('user_id', $studentIds)->get()->keyBy('user_id');

        $summary = $members->map(function ($m) use ($attendances, $uniqueDays, $studentUsers) {
            $userLogs = $attendances->where('student_id', $m->student_id);
            $present = $userLogs->where('status', 'present')->count();
            $late = $userLogs->where('status', 'late')->count();
            $absent = $userLogs->where('status', 'absent')->count();
            $excused = $userLogs->where('status', 'excused')->count();
            $attended = $present + $late + $excused;
            $rate = $uniqueDays > 0 ? round(($attended / $uniqueDays) * 100) : 100;
            $u = $studentUsers->get($m->student_id);

            return [
                'studentId' => $m->student_id,
                'name' => $u ? $u->name : $m->student_id,
                'lrn' => $m->lrn ?: ($u ? $u->lrn : null),
                'gender' => $m->gender ?: ($u ? $u->gender : 'Male'),
                'present' => $present,
                'late' => $late,
                'absent' => $absent,
                'excused' => $excused,
                'attendedDays' => $attended,
                'totalSchoolDays' => $uniqueDays,
                'attendanceRate' => $rate,
            ];
        });

        return response()->json([
            'success' => true,
            'classroomId' => $classroomId,
            'month' => $month,
            'totalSchoolDays' => $uniqueDays,
            'learners' => $summary,
        ]);
    }

    // GET /api/classroom/eosy-report

    public function getEosyReport(Request $request)

    {

        $classroomId = $request->query('classroomId');

        if (! $classroomId) {

            return response()->json(['error' => 'Missing classroomId parameter.'], 400);

        }



        $classroom = Classroom::where('classroom_id', strtoupper($classroomId))->first();

        if (! $classroom) {

            return response()->json(['error' => 'Classroom not found.'], 404);

        }



        if (! $this->isClassroomOwner($classroom, $request->user())) {

            return response()->json(['error' => 'Forbidden.'], 403);

        }



        $members = ClassroomMember::where('classroom_id', strtoupper($classroomId))->get();

        $studentIds = $members->pluck('student_id')->toArray();

        $userMap = User::whereIn('user_id', $studentIds)->get()->keyBy('user_id');



        // Query all progress logs for this classroom or enrolled students

        $logs = ProgressLog::where(function ($q) use ($classroomId, $studentIds) {

            $q->where('classroom_id', strtoupper($classroomId))

                ->orWhereIn('student_id', $studentIds);

        })->get();



        $roster = [];



        foreach ($members as $member) {

            $sId = $member->student_id;

            $sLogs = $logs->where('student_id', $sId);

            $u = $userMap->get($sId);

            $studentName = $u ? $u->name : null;



            // 1. Pre-Test and Post-Test statistics

            $preLogs = $sLogs->where('assessment_type', 'pre-test');

            $postLogs = $sLogs->where('assessment_type', 'post-test');



            $preAvg = $preLogs->count() > 0

                ? round($preLogs->avg(fn ($l) => ($l->score / max(1, $l->total_questions)) * 100), 1)

                : null;



            $postAvg = $postLogs->count() > 0

                ? round($postLogs->avg(fn ($l) => ($l->score / max(1, $l->total_questions)) * 100), 1)

                : null;



            $learningGain = null;

            if ($preAvg !== null && $postAvg !== null) {

                if ($preAvg < 100) {

                    $learningGain = round((($postAvg - $preAvg) / (100 - $preAvg)) * 100, 1);

                } else {

                    $learningGain = round($postAvg - $preAvg, 1);

                }

            }



            // 2. Term-by-Term (Quarterly) Averages

            $q1Logs = $sLogs->filter(fn ($l) => in_array($l->term, ['Quarter 1', 'Term 1']));

            $q2Logs = $sLogs->filter(fn ($l) => in_array($l->term, ['Quarter 2', 'Term 2']));

            $q3Logs = $sLogs->filter(fn ($l) => in_array($l->term, ['Quarter 3', 'Term 3']));

            $q4Logs = $sLogs->filter(fn ($l) => in_array($l->term, ['Quarter 4', 'Term 4']));



            $q1Avg = $q1Logs->count() > 0 ? round($q1Logs->avg(fn ($l) => ($l->score / max(1, $l->total_questions)) * 100), 1) : null;

            $q2Avg = $q2Logs->count() > 0 ? round($q2Logs->avg(fn ($l) => ($l->score / max(1, $l->total_questions)) * 100), 1) : null;

            $q3Avg = $q3Logs->count() > 0 ? round($q3Logs->avg(fn ($l) => ($l->score / max(1, $l->total_questions)) * 100), 1) : null;

            $q4Avg = $q4Logs->count() > 0 ? round($q4Logs->avg(fn ($l) => ($l->score / max(1, $l->total_questions)) * 100), 1) : null;



            // Compute overall general average (DepEd passing standard >= 75)

            $allScores = $sLogs->map(fn ($l) => ($l->score / max(1, $l->total_questions)) * 100);

            $generalAverage = $allScores->count() > 0 ? round($allScores->avg(), 1) : 0;



            // Promotion status

            $currentGrade = (int) $classroom->grade_level;

            $nextGrade = $currentGrade < 6 ? $currentGrade + 1 : 6;



            $status = $member->status;

            if (! $status || $status === 'enrolled') {

                if ($generalAverage >= 75) {

                    $status = 'ELIGIBLE FOR PROMOTION';

                } elseif ($generalAverage >= 60) {

                    $status = 'CONDITIONAL / REMEDIAL';

                } else {

                    $status = 'RETAINED';

                }

            }



            $roster[] = [

                'studentId' => $sId,

                'studentName' => $studentName,

                'status' => $status,

                'promotedToGrade' => $member->promoted_to_grade,

                'promotedAt' => $member->promoted_at ? $member->promoted_at->toIso8601String() : null,

                'preTestAvg' => $preAvg,

                'postTestAvg' => $postAvg,

                'learningGain' => $learningGain,

                'termAverages' => [

                    'Q1' => $q1Avg,

                    'Q2' => $q2Avg,

                    'Q3' => $q3Avg,

                    'Q4' => $q4Avg,

                ],

                'generalAverage' => $generalAverage,

                'currentGrade' => $currentGrade,

                'suggestedGrade' => $nextGrade,

                'totalQuizzesTaken' => $sLogs->count(),

            ];

        }



        return response()->json([

            'classroomId' => $classroom->classroom_id,

            'subject' => $classroom->subject,

            'gradeLevel' => $classroom->grade_level,

            'sectionName' => $classroom->section_name,

            'schoolYear' => $classroom->school_year ?? '2026-2027',

            'term' => $classroom->term ?? 'Quarter 1',

            'roster' => $roster,

        ]);

    }



    // POST /api/classroom/promote

    public function promoteStudents(Request $request)

    {

        $request->validate([

            'classroomId' => 'required|string',

            'studentIds' => 'required|array|min:1',

            'remarks' => 'nullable|string',

        ]);



        $classroomId = strtoupper($request->input('classroomId'));

        $studentIds = $request->input('studentIds');

        $remarks = $request->input('remarks');



        $classroom = Classroom::where('classroom_id', $classroomId)->first();

        if (! $classroom) {

            return response()->json(['error' => 'Classroom not found.'], 404);

        }



        if (! $this->isClassroomOwner($classroom, $request->user())) {

            return response()->json(['error' => 'Forbidden.'], 403);

        }



        $currentGrade = (int) $classroom->grade_level;

        $nextGrade = $currentGrade < 6 ? $currentGrade + 1 : 6;

        $schoolYear = $classroom->school_year ?? '2026-2027';



        $promotedResults = [];

        $now = now();



        foreach ($studentIds as $sId) {

            $member = ClassroomMember::where('classroom_id', $classroomId)

                ->where('student_id', $sId)

                ->first();



            $sLogs = ProgressLog::where('student_id', $sId)

                ->where(function ($q) use ($classroomId) {

                    $q->where('classroom_id', $classroomId)->orWhereNull('classroom_id');

                })->get();



            $preAvg = $sLogs->where('assessment_type', 'pre-test')->avg(fn ($l) => ($l->score / max(1, $l->total_questions)) * 100);

            $postAvg = $sLogs->where('assessment_type', 'post-test')->avg(fn ($l) => ($l->score / max(1, $l->total_questions)) * 100);

            $learningGain = ($preAvg !== null && $postAvg !== null && $preAvg < 100)

                ? (($postAvg - $preAvg) / (100 - $preAvg)) * 100

                : null;



            $q1Avg = $sLogs->filter(fn ($l) => in_array($l->term, ['Quarter 1', 'Term 1']))->avg(fn ($l) => ($l->score / max(1, $l->total_questions)) * 100);

            $q2Avg = $sLogs->filter(fn ($l) => in_array($l->term, ['Quarter 2', 'Term 2']))->avg(fn ($l) => ($l->score / max(1, $l->total_questions)) * 100);

            $q3Avg = $sLogs->filter(fn ($l) => in_array($l->term, ['Quarter 3', 'Term 3']))->avg(fn ($l) => ($l->score / max(1, $l->total_questions)) * 100);

            $q4Avg = $sLogs->filter(fn ($l) => in_array($l->term, ['Quarter 4', 'Term 4']))->avg(fn ($l) => ($l->score / max(1, $l->total_questions)) * 100);



            $allAvg = $sLogs->avg(fn ($l) => ($l->score / max(1, $l->total_questions)) * 100) ?: 75.0;

            $finalAvg = round($allAvg, 1);



            if ($member) {

                $member->status = 'promoted';

                $member->promoted_to_grade = $nextGrade;

                $member->final_average = $finalAvg;

                $member->promoted_at = $now;

                $member->save();

            }



            // Save permanent transcript record in student_academic_records

            StudentAcademicRecord::updateOrCreate(

                [

                    'student_id' => $sId,

                    'school_year' => $schoolYear,

                    'grade_level' => $currentGrade,

                    'subject' => $classroom->subject,

                ],

                [

                    'classroom_id' => $classroomId,

                    'pre_test_score' => $preAvg ? round($preAvg, 1) : null,

                    'post_test_score' => $postAvg ? round($postAvg, 1) : null,

                    'learning_gain' => $learningGain ? round($learningGain, 1) : null,

                    'term_1_score' => $q1Avg ? round($q1Avg, 1) : null,

                    'term_2_score' => $q2Avg ? round($q2Avg, 1) : null,

                    'term_3_score' => $q3Avg ? round($q3Avg, 1) : null,

                    'term_4_score' => $q4Avg ? round($q4Avg, 1) : null,

                    'final_average' => $finalAvg,

                    'promotional_status' => 'PROMOTED',

                    'promoted_to_grade' => $nextGrade,

                    'teacher_user_id' => $request->user()->id,

                    'remarks' => $remarks ?: "Successfully promoted from Grade {$currentGrade} to Grade {$nextGrade}.",

                ]

            );



            $promotedResults[] = [

                'studentId' => $sId,

                'fromGrade' => $currentGrade,

                'toGrade' => $nextGrade,

                'finalAverage' => $finalAvg,

            ];

        }



        return response()->json([

            'success' => true,

            'message' => 'Successfully promoted '.count($promotedResults)." student(s) to Grade {$nextGrade}!",

            'promotedCount' => count($promotedResults),

            'promotedStudents' => $promotedResults,

        ]);

    }



    // GET /api/student/academic-history

    public function getStudentAcademicHistory(Request $request)

    {

        $studentId = $request->query('studentId');

        if (! $studentId) {

            return response()->json(['error' => 'Missing studentId parameter.'], 400);

        }



        $records = StudentAcademicRecord::where('student_id', strtoupper(preg_replace('/\s+/', '-', trim($studentId))))

            ->orderBy('school_year', 'desc')

            ->orderBy('grade_level', 'desc')

            ->get();



        return response()->json($records);

    }

    /**
     * POST /api/lesson/extract-document
     * Extracts text, slide titles, and suggested topic from an uploaded PDF or PPTX file.
     */
    public function extractDocument(Request $request)
    {
        $request->validate([
            'file' => 'nullable|file|max:20480',
            'fileBase64' => 'nullable|string',
            'fileType' => 'nullable|string',
            'fileName' => 'nullable|string',
        ]);

        $fileName = (string) $request->input('fileName', '');
        $fileType = strtolower((string) $request->input('fileType', ''));

        if ($request->hasFile('file')) {
            $uploaded = $request->file('file');
            $fileName = $uploaded->getClientOriginalName();
            $ext = strtolower($uploaded->getClientOriginalExtension());
            if ($ext === 'pptx') $fileType = 'pptx';
            elseif ($ext === 'pdf') $fileType = 'pdf';
            $binary = file_get_contents($uploaded->getRealPath());
        } elseif ($request->filled('fileBase64')) {
            $binary = base64_decode($request->input('fileBase64'));
            if (!$fileType && $fileName) {
                $ext = strtolower(pathinfo($fileName, PATHINFO_EXTENSION));
                if ($ext === 'pptx') $fileType = 'pptx';
                elseif ($ext === 'pdf') $fileType = 'pdf';
            }
        } else {
            return response()->json(['error' => 'No file or fileBase64 provided.'], 422);
        }

        $slides = [];
        $text = '';

        if ($fileType === 'pptx') {
            $slides = $this->extractTextFromPptx($binary);
            $text = implode("\n\n", $slides);
        } elseif ($fileType === 'pdf') {
            $text = $this->extractTextFromPdf($binary);
        }

        $cleanTopic = preg_replace('/(\.pptx|\.pdf)$/i', '', str_replace(['_', '-'], ' ', $fileName));

        return response()->json([
            'success' => true,
            'fileName' => $fileName,
            'fileType' => $fileType ?: 'document',
            'slidesCount' => count($slides),
            'slides' => $slides,
            'text' => $text,
            'suggestedTopic' => trim($cleanTopic),
        ]);
    }

    /**
     * Helper to extract slide text from a PowerPoint PPTX file.
     */
    public function extractTextFromPptx(string $binaryData): array
    {
        $tempFile = tempnam(sys_get_temp_dir(), 'pptx_');
        file_put_contents($tempFile, $binaryData);
        $zip = new \ZipArchive();
        $slides = [];

        if ($zip->open($tempFile) === true) {
            $slideIndex = 1;
            while (($slideXml = $zip->getFromName("ppt/slides/slide{$slideIndex}.xml")) !== false) {
                preg_match_all('/<a:t[^>]*>(.*?)<\/a:t>/is', $slideXml, $matches);
                if (!empty($matches[1])) {
                    $cleaned = array_map(function ($t) {
                        return trim(html_entity_decode($t, ENT_QUOTES | ENT_XML1, 'UTF-8'));
                    }, $matches[1]);
                    $cleaned = array_filter($cleaned);
                    if (!empty($cleaned)) {
                        $slideContent = implode(' ', $cleaned);
                        $slides[] = "Slide {$slideIndex}: {$slideContent}";
                    }
                }
                $slideIndex++;
            }
            $zip->close();
        }

        @unlink($tempFile);
        return $slides;
    }

    /**
     * Helper to extract raw text blocks from a PDF document.
     */
    public function extractTextFromPdf(string $binaryData): string
    {
        $text = '';
        if (preg_match_all('/BT[\s\r\n]+(.*?)[\s\r\n]+ET/s', $binaryData, $matches)) {
            foreach ($matches[1] as $block) {
                if (preg_match_all('/\((.*?)\)\s*T[jJ]/s', $block, $tMatches)) {
                    $text .= implode(' ', $tMatches[1]) . "\n";
                }
            }
        }
        return trim($text);
    }

}

