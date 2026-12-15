<?php

namespace App\Console\Commands;

use App\Models\Classroom;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Cache;

class BackfillClassroomCompetencies extends Command
{
    protected $signature = 'guro:backfill-competencies';

    protected $description = 'Backfill DepEd MELC learning competencies and competencyId alignment tags on existing classroom lessons without overwriting teacher content.';

    public function handle(): int
    {
        $melcDefaults = [
            'Mathematics|4|Fractions' => [
                ['id' => 'C1', 'melcCode' => 'M4NS-IIa-1', 'description' => 'At the end of this lesson, students are expected to identify the numerator, denominator, and types of fractions.', 'bloomLevel' => 'Remembering'],
                ['id' => 'C2', 'melcCode' => 'M4NS-IIg-83', 'description' => 'At the end of this lesson, students are expected to perform addition and subtraction of similar and dissimilar fractions accurately.', 'bloomLevel' => 'Applying'],
            ],
            'Mathematics|5|Decimals' => [
                ['id' => 'C1', 'melcCode' => 'M5NS-IIa-104.2', 'description' => 'At the end of this lesson, students are expected to read, write, and determine the place value of decimal numbers.', 'bloomLevel' => 'Understanding'],
                ['id' => 'C2', 'melcCode' => 'M5NS-IIb-106.1', 'description' => 'At the end of this lesson, students are expected to compare, round, and perform operations on decimal numbers accurately.', 'bloomLevel' => 'Applying'],
            ],
            'Mathematics|6|Algebraic Equations' => [
                ['id' => 'C1', 'melcCode' => 'M6AL-IIIe-16', 'description' => 'At the end of this lesson, students are expected to differentiate expressions from equations and identify variables and constants.', 'bloomLevel' => 'Understanding'],
                ['id' => 'C2', 'melcCode' => 'M6AL-IIIf-19', 'description' => 'At the end of this lesson, students are expected to translate word phrases and solve simple linear equations accurately.', 'bloomLevel' => 'Applying'],
            ],
            'English|4|Figurative Language' => [
                ['id' => 'C1', 'melcCode' => 'EN4V-IIe-34', 'description' => 'At the end of this lesson, students are expected to identify and distinguish similes, metaphors, and personification.', 'bloomLevel' => 'Understanding'],
                ['id' => 'C2', 'melcCode' => 'EN4RC-IIe-30', 'description' => 'At the end of this lesson, students are expected to interpret the meaning of figurative language in sentences and texts.', 'bloomLevel' => 'Analyzing'],
            ],
            'English|5|Short Story Comprehension' => [
                ['id' => 'C1', 'melcCode' => 'EN5RC-Ia-2.1', 'description' => 'At the end of this lesson, students are expected to identify key story elements including characters, setting, and plot.', 'bloomLevel' => 'Remembering'],
                ['id' => 'C2', 'melcCode' => 'EN5RC-Ic-2.23', 'description' => 'At the end of this lesson, students are expected to analyze cause-and-effect, sequence of events, and the main theme.', 'bloomLevel' => 'Analyzing'],
            ],
            'English|5|Adjectives' => [
                ['id' => 'C1', 'melcCode' => 'EN5G-IIa-3.9', 'description' => 'At the end of this lesson, students are expected to identify descriptive, limiting, and degree forms of adjectives.', 'bloomLevel' => 'Understanding'],
                ['id' => 'C2', 'melcCode' => 'EN5G-IIb-3.9', 'description' => 'At the end of this lesson, students are expected to use the correct order and degrees of comparison of adjectives in sentences.', 'bloomLevel' => 'Applying'],
            ],
            'English|6|Idiomatic Expressions' => [
                ['id' => 'C1', 'melcCode' => 'EN6V-Ia-12.3.1', 'description' => 'At the end of this lesson, students are expected to infer the meaning of common idiomatic expressions using context clues.', 'bloomLevel' => 'Understanding'],
                ['id' => 'C2', 'melcCode' => 'EN6WC-Ia-2.2.2', 'description' => 'At the end of this lesson, students are expected to use appropriate idiomatic expressions accurately in sentences.', 'bloomLevel' => 'Applying'],
            ],
        ];

        $updatedClassrooms = 0;
        $updatedTopics = 0;

        Classroom::chunk(50, function ($classrooms) use ($melcDefaults, &$updatedClassrooms, &$updatedTopics) {
            foreach ($classrooms as $classroom) {
                $bank = $classroom->custom_item_bank;
                if (! is_array($bank) || empty($bank)) {
                    continue;
                }

                $dirty = false;
                foreach ($bank as $subject => $grades) {
                    if ($subject === '__deactivated_subjects' || ! is_array($grades)) {
                        continue;
                    }
                    foreach ($grades as $grade => $topics) {
                        if (! is_array($topics)) {
                            continue;
                        }
                        foreach ($topics as $topic => $topicNode) {
                            if (! is_array($topicNode)) {
                                continue;
                            }

                            $key = "{$subject}|{$grade}|{$topic}";
                            $study = $topicNode['studyContent'] ?? [];
                            if (! is_array($study)) {
                                $study = [];
                            }

                            $comps = $study['competencies'] ?? null;
                            if (! is_array($comps) || empty($comps)) {
                                $comps = $melcDefaults[$key] ?? [
                                    [
                                        'id' => 'C1',
                                        'description' => "At the end of this lesson, students are expected to understand the core concepts of {$topic}.",
                                        'bloomLevel' => 'Understanding',
                                    ],
                                    [
                                        'id' => 'C2',
                                        'description' => "At the end of this lesson, students are expected to apply {$topic} concepts accurately in exercises.",
                                        'bloomLevel' => 'Applying',
                                    ],
                                ];
                                $study['competencies'] = $comps;
                                $dirty = true;
                            }

                            if (! empty($study['definitions']) && is_array($study['definitions'])) {
                                foreach ($study['definitions'] as $idx => $def) {
                                    if (is_array($def) && empty($def['competencyId'])) {
                                        $study['definitions'][$idx]['competencyId'] = $comps[$idx % count($comps)]['id'];
                                        $dirty = true;
                                    }
                                }
                            }

                            if (! empty($study['refresherQuiz']) && is_array($study['refresherQuiz'])) {
                                foreach ($study['refresherQuiz'] as $idx => $ref) {
                                    if (is_array($ref) && empty($ref['competencyId'])) {
                                        $study['refresherQuiz'][$idx]['competencyId'] = $comps[$idx % count($comps)]['id'];
                                        $dirty = true;
                                    }
                                }
                            }

                            $topicNode['studyContent'] = $study;

                            foreach ($topicNode as $tier => $categories) {
                                if ($tier === 'studyContent' || ! is_array($categories)) {
                                    continue;
                                }
                                foreach ($categories as $cat => $qList) {
                                    if (! is_array($qList)) {
                                        continue;
                                    }
                                    foreach ($qList as $idx => $q) {
                                        if (is_array($q) && empty($q['competencyId'])) {
                                            $topicNode[$tier][$cat][$idx]['competencyId'] = $comps[$idx % count($comps)]['id'];
                                            $dirty = true;
                                        }
                                    }
                                }
                            }

                            $bank[$subject][$grade][$topic] = $topicNode;
                            $updatedTopics++;
                        }
                    }
                }

                if ($dirty) {
                    $classroom->custom_item_bank = $bank;
                    $classroom->save();
                    Cache::forget('classroom_bank_'.strtoupper($classroom->classroom_id));
                    $updatedClassrooms++;
                }
            }
        });

        Cache::forget('global_item_bank');
        $this->info("Backfilled competencies across {$updatedClassrooms} classroom(s) ({$updatedTopics} topic(s) checked).");

        return self::SUCCESS;
    }
}
