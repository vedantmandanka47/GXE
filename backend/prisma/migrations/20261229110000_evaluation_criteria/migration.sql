BEGIN;
LOCK TABLE evaluation_periods, team_evaluations IN SHARE ROW EXCLUSIVE MODE;
CREATE TABLE evaluation_criteria (
  round "EvaluationRound" PRIMARY KEY,
  items JSONB NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  locked BOOLEAN NOT NULL DEFAULT FALSE
);

-- Preserve the exact pre-migration scoring keys. Scores themselves are never rewritten.
INSERT INTO evaluation_criteria (round, items) VALUES
('ROUND_1', $items$[
  {
    "key": "innovation",
    "label": "Innovation & Originality",
    "description": "Uniqueness of the proposed concept, novelty of the approach, and creative problem solving.",
    "maxScore": 35
  },
  {
    "key": "feasibility",
    "label": "Feasibility & Practicality",
    "description": "Real-world applicability, operational viability, and market/industry relevance.",
    "maxScore": 35
  },
  {
    "key": "technicalApproach",
    "label": "Technical Approach & Code Quality",
    "description": "Architecture design, tech stack selection, implementation methodology, and code structure.",
    "maxScore": 30
  }
]$items$),
('ROUND_2', $items$[
  {
    "key": "codeQualityArchitecture",
    "label": "Code Quality & System Architecture",
    "description": "Robust architectural patterns, maintainability, modularity, security, and repository cleanliness.",
    "maxScore": 25
  },
  {
    "key": "uiUxDesign",
    "label": "UI/UX Design & User Experience",
    "description": "Intuitive interface, responsive visual aesthetics, navigation fluidity, and accessibility.",
    "maxScore": 20
  },
  {
    "key": "implementationProgress",
    "label": "Implementation Progress & Completeness",
    "description": "Feature delivery depth, execution against problem requirements, and functional scope.",
    "maxScore": 25
  },
  {
    "key": "workingDemoDelivery",
    "label": "Working Demo & Live Delivery",
    "description": "Stability during live demonstration, test coverage, and presentation clarity.",
    "maxScore": 20
  },
  {
    "key": "scalabilityImpact",
    "label": "Scalability & Business Impact",
    "description": "Enterprise scalability potential, performance under load, and measurable value proposition.",
    "maxScore": 10
  }
]$items$);

DO $$
BEGIN
  IF to_regclass('evaluation_criteria_rollback') IS NOT NULL THEN
    UPDATE evaluation_criteria c SET items = a.items, revision = a.revision, locked = a.locked
    FROM evaluation_criteria_rollback a WHERE c.round = a.round;
    DROP TABLE evaluation_criteria_rollback;
  END IF;
END $$;

-- Include periods already moved to the future after a previous start.
UPDATE evaluation_criteria c SET locked = TRUE
WHERE EXISTS (SELECT FROM team_evaluations e WHERE e.round = c.round)
   OR EXISTS (SELECT FROM evaluation_periods p WHERE p.round = c.round AND p."startsAt" <= clock_timestamp())
   OR EXISTS (
     SELECT FROM system_audit_logs l
     WHERE l."targetType" = 'EVALUATION_PERIOD' AND l."targetId" = c.round::text
       AND (l.metadata::jsonb->>'previousStart')::timestamptz <= (l."createdAt" AT TIME ZONE 'UTC')
   );

-- Retain the lock even if a period is rescheduled or an evaluation is later removed.
CREATE FUNCTION remember_criteria_lock() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'evaluation_periods' THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW."startsAt" > clock_timestamp() THEN RETURN NEW; END IF;
    ELSIF TG_OP = 'UPDATE' THEN
      IF LEAST(OLD."startsAt", NEW."startsAt") > clock_timestamp() THEN RETURN NEW; END IF;
    ELSE
      IF OLD."startsAt" <= clock_timestamp() THEN
        UPDATE evaluation_criteria SET locked = TRUE WHERE round = OLD.round AND NOT locked;
      END IF;
      RETURN OLD;
    END IF;
  END IF;
  UPDATE evaluation_criteria SET locked = TRUE WHERE round = NEW.round AND NOT locked;
  RETURN NEW;
END $$;
CREATE TRIGGER lock_on_period AFTER INSERT OR UPDATE OR DELETE ON evaluation_periods
  FOR EACH ROW EXECUTE FUNCTION remember_criteria_lock();
CREATE TRIGGER lock_on_score AFTER INSERT ON team_evaluations
  FOR EACH ROW EXECUTE FUNCTION remember_criteria_lock();
COMMIT;
