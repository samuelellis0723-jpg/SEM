const { defaultCompanyService } = require('../services/companyService');

function createCompanyController(companyService = defaultCompanyService) {
  return {
    async listMembers(req, res, next) {
      try {
        const result = await companyService.listMembers({ auth: req.auth });
        res.status(200).json({
          datos: result.items,
          dato: result,
        });
      } catch (err) {
        next(err);
      }
    },

    async createMember(req, res, next) {
      try {
        const result = await companyService.createMember({
          auth: req.auth,
          ...req.body,
        });
        res.status(201).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async listStaff(req, res, next) {
      try {
        const items = await companyService.listStaff({ auth: req.auth });
        res.status(200).json({
          datos: items,
          dato: { items },
        });
      } catch (err) {
        next(err);
      }
    },

    async listBranches(req, res, next) {
      try {
        const result = await companyService.listBranches({ auth: req.auth });
        res.status(200).json({
          datos: result.branches,
          meta: { isMultiBranch: result.isMultiBranch },
        });
      } catch (err) {
        next(err);
      }
    },

    async createBranch(req, res, next) {
      try {
        const branch = await companyService.createBranch({
          auth: req.auth,
          ...req.body,
        });
        res.status(201).json({ dato: branch });
      } catch (err) {
        next(err);
      }
    },

    async previewMembersImport(req, res, next) {
      try {
        const result = await companyService.previewMembersImport({
          auth: req.auth,
          branchId: req.body.branchId,
          rows: req.body.rows,
          csv: req.body.csv,
        });
        res.status(200).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async commitMembersImport(req, res, next) {
      try {
        const result = await companyService.commitMembersImport({
          auth: req.auth,
          previewId: req.body.previewId,
          rows: req.body.rows,
          csv: req.body.csv,
          branchId: req.body.branchId,
        });
        res.status(200).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async listPayments(req, res, next) {
      try {
        const q = req.validated?.query || req.query || {};
        const result = await companyService.listPayments({
          auth: req.auth,
          branchId: q.branchId,
          status: q.status,
          clientProfileId: q.clientProfileId,
        });
        res.status(200).json({
          datos: result.payments,
          meta: { aiUsed: false, paymentsAiCostUsd: 0 },
        });
      } catch (err) {
        next(err);
      }
    },

    async createPayment(req, res, next) {
      try {
        const result = await companyService.createPayment({
          auth: req.auth,
          ...req.body,
        });
        res.status(201).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async voidPayment(req, res, next) {
      try {
        const result = await companyService.voidPayment({
          auth: req.auth,
          paymentId: req.params.id,
          reason: req.body.reason,
        });
        res.status(200).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async listMachineReports(req, res, next) {
      try {
        const q = req.validated?.query || req.query || {};
        const reports = await companyService.listMachineReports({
          auth: req.auth,
          branchId: q.branchId,
          status: q.status,
        });
        res.status(200).json({ datos: reports, meta: { total: reports.length } });
      } catch (err) {
        next(err);
      }
    },

    async createOrVoteMachineReport(req, res, next) {
      try {
        const result = await companyService.createOrVoteMachineReport({
          auth: req.auth,
          ...req.body,
        });
        const statusCode = result.action === 'created' ? 201 : 200;
        res.status(statusCode).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async updateMachineReportStatus(req, res, next) {
      try {
        const updated = await companyService.updateMachineReportStatus({
          auth: req.auth,
          reportId: req.params.id,
          status: req.body.status,
        });
        res.status(200).json({ dato: updated });
      } catch (err) {
        next(err);
      }
    },

    async submitInboxMessage(req, res, next) {
      try {
        const result = await companyService.submitInboxMessage({
          auth: req.auth,
          branchId: req.body.branchId,
          category: req.body.category,
          isAnonymous: req.body.isAnonymous ?? req.body.is_anonymous,
          subject: req.body.subject,
          message: req.body.message,
        });
        res.status(201).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },

    async listAnonymousInbox(req, res, next) {
      try {
        const q = req.validated?.query || req.query || {};
        const items = await companyService.listAnonymousInbox({
          auth: req.auth,
          branchId: q.branchId,
          status: q.status,
        });
        res.status(200).json({ datos: items, meta: { total: items.length } });
      } catch (err) {
        next(err);
      }
    },

    async listEvents(req, res, next) {
      try {
        const q = req.validated?.query || req.query || {};
        const events = await companyService.listEvents({
          auth: req.auth,
          branchId: q.branchId,
          activeOnly: q.activeOnly === 'true' || q.activeOnly === true,
        });
        res.status(200).json({ datos: events, meta: { total: events.length } });
      } catch (err) {
        next(err);
      }
    },

    async createEvent(req, res, next) {
      try {
        const event = await companyService.createEvent({
          auth: req.auth,
          ...req.body,
        });
        res.status(201).json({ dato: event });
      } catch (err) {
        next(err);
      }
    },

    async reassignStaffPortfolio(req, res, next) {
      try {
        const result = await companyService.reassignStaffPortfolio({
          auth: req.auth,
          ...req.body,
        });
        res.status(200).json({ dato: result });
      } catch (err) {
        next(err);
      }
    },
  };
}

module.exports = {
  createCompanyController,
};
