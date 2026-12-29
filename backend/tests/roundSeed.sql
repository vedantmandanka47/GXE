INSERT INTO registrations(id,name,"enrollmentNumber","mobileNumber",email,college,branch,university,state,city,"instituteIdCard","updatedAt","supabaseUserId")
SELECT i,'Student '||i,i,i,i||'@example.test','College','Engineering','University','State','City','test',now(),'user'||i FROM generate_series(1,3) i;
INSERT INTO teams(id,name,code,"leaderId","finalSelected","updatedAt") SELECT i,CASE WHEN i=1 THEN 'Team Meridian' ELSE 'Team Two' END,'ABC'||i,i,i=1,now() FROM generate_series(1,2) i;
INSERT INTO team_members(id,"teamId","registrationId") VALUES('member','1','3');
INSERT INTO team_submissions(id,"teamId","submittedById","problemStatementId","githubUrl","driveUrl","updatedAt","submittedAt") SELECT i,i,i,'PS-0'||i,'https://github.com/example/team'||i,'https://drive.google.com/demo'||i,'2026-12-20 10:00','2026-12-20 10:00' FROM generate_series(1,2) i;
INSERT INTO system_configs(id,"problemStatementPdfPath","problemStatementPdfName","updatedAt") VALUES ('global','legacy.pdf','Campus mobility.pdf',now());
INSERT INTO app_users(id,"supabaseUserId",email,role,"updatedAt") VALUES ('judge','judge','judge@example.test','EVALUATOR_L1',now());
INSERT INTO team_evaluations(id,"teamId","evaluatorId",round,scores,"totalScore","updatedAt") VALUES ('score','1','judge','ROUND_1','{"innovation":30}',30,now());
