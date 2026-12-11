const { applyCopilotActions } = require('../../src/services/copilotActions');

const CID = '11111111-1111-4111-8111-111111111111';
const RID = '22222222-2222-4222-8222-222222222222';

function fakeBio() {
  return {
    createPrivateNote: jest.fn().mockResolvedValue({}),
    createInBodyRecord: jest.fn().mockResolvedValue({}),
    createAnthropometry: jest.fn().mockResolvedValue({}),
    createPhysicalTest: jest.fn().mockResolvedValue({}),
    updateClientRecord: jest.fn().mockResolvedValue({}),
  };
}

describe('applyCopilotActions', () => {
  it('crea notas y edita InBody validando datos', async () => {
    const bio = fakeBio();
    const res = await applyCopilotActions({
      auth: { userId: 'u' },
      biomechanicsService: bio,
      actions: [
        { type: 'add_note', clientProfileId: CID, data: { noteText: 'Le gusta el remo' } },
        { type: 'update_inbody', clientProfileId: CID, recordId: RID, data: { bodyFatPct: 20 } },
      ],
    });
    expect(res.map((r) => r.ok)).toEqual([true, true]);
    expect(bio.updateClientRecord).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'inbody', recordId: RID, changes: { bodyFatPct: 20 } })
    );
  });

  it('rechaza campos desconocidos, ediciones sin id y tipos inválidos sin lanzar', async () => {
    const bio = fakeBio();
    const res = await applyCopilotActions({
      auth: {},
      biomechanicsService: bio,
      actions: [
        { type: 'update_inbody', clientProfileId: CID, data: { bodyFatPct: 20 } },
        { type: 'create_inbody', clientProfileId: CID, data: { tenant_id: 'x' } },
        { type: 'drop_table', clientProfileId: CID, data: {} },
      ],
    });
    expect(res.map((r) => r.ok)).toEqual([false, false, false]);
    expect(bio.updateClientRecord).not.toHaveBeenCalled();
    expect(bio.createInBodyRecord).not.toHaveBeenCalled();
  });

  it('reporta el error del servicio (cliente no asignado)', async () => {
    const bio = fakeBio();
    bio.createPrivateNote.mockRejectedValue({ mensaje: 'Solo el entrenador titular' });
    const [r] = await applyCopilotActions({
      auth: {}, biomechanicsService: bio,
      actions: [{ type: 'add_note', clientProfileId: CID, data: { noteText: 'x' } }],
    });
    expect(r).toMatchObject({ ok: false, error: 'Solo el entrenador titular' });
  });
});
