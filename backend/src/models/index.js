/**
 * Capa de modelos y repositorios SQL de SEM (PostgreSQL + RLS multi-tenant).
 * Centraliza el acceso a datos de los 7 dominios (44 tablas de negocio).
 */
const { createPgAuthRepository } = require('./authModel');
const { createPgBiomechanicsRepository } = require('./biomechanicsModel');
const { createPgChatRepository } = require('./chatModel');
const { createPgCompanyRepository } = require('./companyModel');
const { createPgCronRepository } = require('./cronModel');
const { createPgPushAndAppointmentsRepository } = require('./pushModel');
const { createPgReceptionRepository } = require('./receptionModel');
const { createPgRoutineRepository } = require('./routineModel');
const { createPgSuperAdminRepository } = require('./superAdminModel');
const { createPgTrainerRepository } = require('./trainerModel');

module.exports = {
  createPgAuthRepository,
  createPgBiomechanicsRepository,
  createPgChatRepository,
  createPgCompanyRepository,
  createPgCronRepository,
  createPgPushAndAppointmentsRepository,
  createPgReceptionRepository,
  createPgRoutineRepository,
  createPgSuperAdminRepository,
  createPgTrainerRepository,
};
