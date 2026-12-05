// 공고 2.6절이 요구하는 `data-testid` 표지 45개.
//
// 왜 상수로 두는가: 공고 3.2절 5번은 표지 이름이 틀리면 **그 뒤 평가가 모두 실패**한다고
// 적는다. 문자열을 화면마다 손으로 적으면 철자 사고가 난다. 여기 한 군데에 두고
// `TESTID.buildSha` 처럼만 쓴다. 이름 자체는 공고가 정한 값이라 **바꾸지 않는다.**
//
// 화면별 배치는 DESIGN 7.2절의 배치표가 정한다. 이 파일은 이름만 담는다.

export const TESTID = {
  aiDraft: 'ai-draft',
  answerChoice: 'answer-choice',
  attemptQuestion: 'attempt-question',
  buildSha: 'build-sha',
  contestEnds: 'contest-ends',
  contestLink: 'contest-link',
  contestNew: 'contest-new',
  contestSave: 'contest-save',
  contestStarts: 'contest-starts',
  contestTitle: 'contest-title',
  correctChoice: 'correct-choice',
  elapsed: 'elapsed',
  leaderboardLink: 'leaderboard-link',
  leaderboardRow: 'leaderboard-row',
  leaveCount: 'leave-count',
  loginEmail: 'login-email',
  loginGithub: 'login-github',
  loginPassword: 'login-password',
  loginSubmit: 'login-submit',
  logout: 'logout',
  myAnswerRow: 'my-answer-row',
  myAnswers: 'my-answers',
  myAnswersLink: 'my-answers-link',
  myChoice: 'my-choice',
  myScore: 'my-score',
  name: 'name',
  questionApprove: 'question-approve',
  questionBody: 'question-body',
  questionChoice1: 'question-choice-1',
  questionChoice2: 'question-choice-2',
  questionChoice3: 'question-choice-3',
  questionChoice4: 'question-choice-4',
  questionCorrect: 'question-correct',
  questionCriterion: 'question-criterion',
  questionEvidence: 'question-evidence',
  questionEvidenceSource: 'question-evidence-source',
  questionSave: 'question-save',
  rank: 'rank',
  result: 'result',
  score: 'score',
  sourceSave: 'source-save',
  sourceText: 'source-text',
  startAttempt: 'start-attempt',
  submitAnswers: 'submit-answers',
  submitter: 'submitter',
} as const;

export type TestId = (typeof TESTID)[keyof typeof TESTID];

/** 표지 개수. 공고 2.6절 기준 45개여야 한다. 단위 시험이 이 값을 본다. */
export const TESTID_COUNT = Object.keys(TESTID).length;
