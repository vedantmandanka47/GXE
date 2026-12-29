/**
 * Evaluator Role and Evaluation Criteria Definitions
 */

const EVALUATION_ROUNDS = {
  ROUND_1: 'ROUND_1',
  ROUND_2: 'ROUND_2'
};

const EVALUATOR_ROLE_TO_ROUND = {
  EVALUATOR_L1: EVALUATION_ROUNDS.ROUND_1,
  EVALUATOR_L2: EVALUATION_ROUNDS.ROUND_2
};

const ROUND_TO_EVALUATOR_ROLE = {
  [EVALUATION_ROUNDS.ROUND_1]: 'EVALUATOR_L1',
  [EVALUATION_ROUNDS.ROUND_2]: 'EVALUATOR_L2'
};

/**
 * Authoritative Evaluation Criteria for Round 1 (Virtual Evaluation Phase)
 * Total Score: 100 Points
 */
const ROUND_1_CRITERIA = [
  {
    key: 'innovation',
    label: 'Innovation & Originality',
    description: 'Uniqueness of the proposed concept, novelty of the approach, and creative problem solving.',
    maxScore: 35
  },
  {
    key: 'feasibility',
    label: 'Feasibility & Practicality',
    description: 'Real-world applicability, operational viability, and market/industry relevance.',
    maxScore: 35
  },
  {
    key: 'technicalApproach',
    label: 'Technical Approach & Code Quality',
    description: 'Architecture design, tech stack selection, implementation methodology, and code structure.',
    maxScore: 30
  }
];

/**
 * Authoritative Evaluation Criteria for Round 2 (Final Evaluation Phase)
 * Total Score: 100 Points
 */
const ROUND_2_CRITERIA = [
  {
    key: 'codeQualityArchitecture',
    label: 'Code Quality & System Architecture',
    description: 'Robust architectural patterns, maintainability, modularity, security, and repository cleanliness.',
    maxScore: 25
  },
  {
    key: 'uiUxDesign',
    label: 'UI/UX Design & User Experience',
    description: 'Intuitive interface, responsive visual aesthetics, navigation fluidity, and accessibility.',
    maxScore: 20
  },
  {
    key: 'implementationProgress',
    label: 'Implementation Progress & Completeness',
    description: 'Feature delivery depth, execution against problem requirements, and functional scope.',
    maxScore: 25
  },
  {
    key: 'workingDemoDelivery',
    label: 'Working Demo & Live Delivery',
    description: 'Stability during live demonstration, test coverage, and presentation clarity.',
    maxScore: 20
  },
  {
    key: 'scalabilityImpact',
    label: 'Scalability & Business Impact',
    description: 'Enterprise scalability potential, performance under load, and measurable value proposition.',
    maxScore: 10
  }
];

const CRITERIA_BY_ROUND = {
  [EVALUATION_ROUNDS.ROUND_1]: ROUND_1_CRITERIA,
  [EVALUATION_ROUNDS.ROUND_2]: ROUND_2_CRITERIA
};

module.exports = {
  EVALUATION_ROUNDS,
  EVALUATOR_ROLE_TO_ROUND,
  ROUND_TO_EVALUATOR_ROLE,
  ROUND_1_CRITERIA,
  ROUND_2_CRITERIA,
  CRITERIA_BY_ROUND
};
