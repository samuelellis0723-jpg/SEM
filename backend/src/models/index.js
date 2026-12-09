/**
 * Capa de modelos y repositorios SQL de SEM (PostgreSQL + RLS multi-tenant).
 * Centraliza el acceso a datos de los 7 dominios (43 tablas de negocio).
 */
const { createPgAuthRepository } = require('../services/authService');
const { createPgBiomechanicsRepository } = require('../services/biomechanicsService');
const { createPgChatRepository } = require('../services/chatService');
const { createPgCompanyRepository } = require('../services/companyService');
const { createPgPushAndAppointmentsRepository } = require('../services/pushService');
const { createPgReceptionRepository } = require('../services/receptionService');
const { createPgRoutineRepository } = require('../services/routineService');
const { createPgSuperAdminRepository } = require('../services/superAdminService');
const { createPgTrainerRepository } = require('../services/trainerService');

module.exports = {
  createPgAuthRepository,
  createPgBiomechanicsRepository,
  createPgChatRepository,
  createPgCompanyRepository,
  createPgPushAndAppointmentsRepository,
  createPgReceptionRepository,
  createPgRoutineRepository,
  createPgSuperAdminRepository,
  createPgTrainerRepository,
};
