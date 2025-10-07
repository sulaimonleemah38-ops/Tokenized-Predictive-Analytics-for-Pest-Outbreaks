import { describe, it, expect, beforeEach } from "vitest";
import { stringUtf8CV, uintCV, buffCV } from "@stacks/transactions";

const ERR_NOT_AUTHORIZED = 100;
const ERR_INVALID_PREDICTION_ID = 101;
const ERR_INVALID_PROBABILITY = 102;
const ERR_INVALID_PEST_TYPE = 103;
const ERR_INVALID_REGION = 104;
const ERR_INVALID_TIMESTAMP = 105;
const ERR_INVALID_MODEL_ID = 106;
const ERR_INVALID_DATA_HASH = 107;
const ERR_PREDICTION_EXISTS = 108;
const ERR_PREDICTION_NOT_FOUND = 109;
const ERR_INVALID_ACCURACY_SCORE = 110;
const ERR_INVALID_STATUS = 111;
const ERR_INVALID_UPDATE_PARAM = 112;
const ERR_UPDATE_NOT_ALLOWED = 113;
const ERR_MAX_PREDICTIONS_EXCEEDED = 114;
const ERR_INVALID_CONFIDENCE = 115;
const ERR_INVALID_RISK_LEVEL = 116;
const ERR_INVALID_EXPIRY = 117;
const ERR_EXPIRED_PREDICTION = 118;
const ERR_AUTHORITY_NOT_VERIFIED = 119;
const ERR_INVALID_VERIFIER = 120;

interface Prediction {
  modelId: number;
  dataHash: Uint8Array;
  probability: number;
  confidence: number;
  pestType: string;
  region: string;
  timestamp: number;
  expiry: number;
  creator: string;
  status: boolean;
  accuracyScore: number;
  riskLevel: string;
  verified: boolean;
}

interface PredictionUpdate {
  updateProbability: number;
  updateConfidence: number;
  updateTimestamp: number;
  updater: string;
}

interface Result<T> {
  ok: boolean;
  value: T;
}

class PredictionRegistryMock {
  state: {
    nextPredictionId: number;
    maxPredictions: number;
    registrationFee: number;
    authorityContract: string | null;
    predictions: Map<number, Prediction>;
    predictionUpdates: Map<number, PredictionUpdate>;
    predictionsByModel: Map<number, number[]>;
  } = {
    nextPredictionId: 0,
    maxPredictions: 10000,
    registrationFee: 500,
    authorityContract: null,
    predictions: new Map(),
    predictionUpdates: new Map(),
    predictionsByModel: new Map(),
  };
  blockHeight: number = 0;
  caller: string = "ST1TEST";
  stxTransfers: Array<{ amount: number; from: string; to: string | null }> = [];

  constructor() {
    this.reset();
  }

  reset() {
    this.state = {
      nextPredictionId: 0,
      maxPredictions: 10000,
      registrationFee: 500,
      authorityContract: null,
      predictions: new Map(),
      predictionUpdates: new Map(),
      predictionsByModel: new Map(),
    };
    this.blockHeight = 0;
    this.caller = "ST1TEST";
    this.stxTransfers = [];
  }

  setAuthorityContract(contractPrincipal: string): Result<boolean> {
    if (contractPrincipal === "SP000000000000000000002Q6VF78") {
      return { ok: false, value: false };
    }
    if (this.state.authorityContract !== null) {
      return { ok: false, value: false };
    }
    this.state.authorityContract = contractPrincipal;
    return { ok: true, value: true };
  }

  setRegistrationFee(newFee: number): Result<boolean> {
    if (!this.state.authorityContract) return { ok: false, value: false };
    this.state.registrationFee = newFee;
    return { ok: true, value: true };
  }

  setMaxPredictions(newMax: number): Result<boolean> {
    if (!this.state.authorityContract) return { ok: false, value: false };
    this.state.maxPredictions = newMax;
    return { ok: true, value: true };
  }

  registerPrediction(
    modelId: number,
    dataHash: Uint8Array,
    probability: number,
    confidence: number,
    pestType: string,
    region: string,
    expiry: number,
    riskLevel: string
  ): Result<number> {
    if (this.state.nextPredictionId >= this.state.maxPredictions) return { ok: false, value: ERR_MAX_PREDICTIONS_EXCEEDED };
    if (modelId <= 0) return { ok: false, value: ERR_INVALID_MODEL_ID };
    if (dataHash.length !== 32) return { ok: false, value: ERR_INVALID_DATA_HASH };
    if (probability < 0 || probability > 100) return { ok: false, value: ERR_INVALID_PROBABILITY };
    if (confidence < 0 || confidence > 100) return { ok: false, value: ERR_INVALID_CONFIDENCE };
    if (!pestType || pestType.length > 50) return { ok: false, value: ERR_INVALID_PEST_TYPE };
    if (!region || region.length > 100) return { ok: false, value: ERR_INVALID_REGION };
    if (expiry <= this.blockHeight) return { ok: false, value: ERR_INVALID_EXPIRY };
    if (!["low", "medium", "high"].includes(riskLevel)) return { ok: false, value: ERR_INVALID_RISK_LEVEL };
    if (!this.state.authorityContract) return { ok: false, value: ERR_AUTHORITY_NOT_VERIFIED };

    this.stxTransfers.push({ amount: this.state.registrationFee, from: this.caller, to: this.state.authorityContract });

    const id = this.state.nextPredictionId;
    const prediction: Prediction = {
      modelId,
      dataHash,
      probability,
      confidence,
      pestType,
      region,
      timestamp: this.blockHeight,
      expiry,
      creator: this.caller,
      status: true,
      accuracyScore: 0,
      riskLevel,
      verified: false,
    };
    this.state.predictions.set(id, prediction);
    const existing = this.state.predictionsByModel.get(modelId) || [];
    this.state.predictionsByModel.set(modelId, [...existing, id]);
    this.state.nextPredictionId++;
    return { ok: true, value: id };
  }

  getPrediction(id: number): Prediction | null {
    return this.state.predictions.get(id) || null;
  }

  updatePrediction(id: number, newProbability: number, newConfidence: number): Result<boolean> {
    const pred = this.state.predictions.get(id);
    if (!pred) return { ok: false, value: false };
    if (pred.creator !== this.caller) return { ok: false, value: false };
    if (this.blockHeight >= pred.expiry) return { ok: false, value: false };
    if (newProbability < 0 || newProbability > 100) return { ok: false, value: false };
    if (newConfidence < 0 || newConfidence > 100) return { ok: false, value: false };

    const updated: Prediction = {
      ...pred,
      probability: newProbability,
      confidence: newConfidence,
      timestamp: this.blockHeight,
    };
    this.state.predictions.set(id, updated);
    this.state.predictionUpdates.set(id, {
      updateProbability: newProbability,
      updateConfidence: newConfidence,
      updateTimestamp: this.blockHeight,
      updater: this.caller,
    });
    return { ok: true, value: true };
  }

  verifyPrediction(id: number, accuracy: number): Result<boolean> {
    const pred = this.state.predictions.get(id);
    if (!pred) return { ok: false, value: false };
    if (!this.state.authorityContract) return { ok: false, value: false };
    if (accuracy < 0 || accuracy > 100) return { ok: false, value: false };

    const updated: Prediction = {
      ...pred,
      accuracyScore: accuracy,
      verified: true,
    };
    this.state.predictions.set(id, updated);
    return { ok: true, value: true };
  }

  getPredictionCount(): Result<number> {
    return { ok: true, value: this.state.nextPredictionId };
  }

  getPredictionsByModel(modelId: number): number[] | null {
    return this.state.predictionsByModel.get(modelId) || null;
  }
}

describe("PredictionRegistry", () => {
  let contract: PredictionRegistryMock;

  beforeEach(() => {
    contract = new PredictionRegistryMock();
    contract.reset();
  });

  it("registers a prediction successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const dataHash = new Uint8Array(32).fill(0);
    const result = contract.registerPrediction(
      1,
      dataHash,
      75,
      80,
      "Locust",
      "Africa",
      100,
      "high"
    );
    expect(result.ok).toBe(true);
    expect(result.value).toBe(0);

    const pred = contract.getPrediction(0);
    expect(pred?.modelId).toBe(1);
    expect(pred?.probability).toBe(75);
    expect(pred?.confidence).toBe(80);
    expect(pred?.pestType).toBe("Locust");
    expect(pred?.region).toBe("Africa");
    expect(pred?.expiry).toBe(100);
    expect(pred?.riskLevel).toBe("high");
    expect(pred?.verified).toBe(false);
    expect(contract.stxTransfers).toEqual([{ amount: 500, from: "ST1TEST", to: "ST2TEST" }]);
  });

  it("rejects registration without authority", () => {
    const dataHash = new Uint8Array(32).fill(0);
    const result = contract.registerPrediction(
      1,
      dataHash,
      75,
      80,
      "Locust",
      "Africa",
      100,
      "high"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_AUTHORITY_NOT_VERIFIED);
  });

  it("rejects invalid probability", () => {
    contract.setAuthorityContract("ST2TEST");
    const dataHash = new Uint8Array(32).fill(0);
    const result = contract.registerPrediction(
      1,
      dataHash,
      101,
      80,
      "Locust",
      "Africa",
      100,
      "high"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_PROBABILITY);
  });

  it("updates a prediction successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const dataHash = new Uint8Array(32).fill(0);
    contract.registerPrediction(
      1,
      dataHash,
      75,
      80,
      "Locust",
      "Africa",
      100,
      "high"
    );
    const result = contract.updatePrediction(0, 85, 90);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const pred = contract.getPrediction(0);
    expect(pred?.probability).toBe(85);
    expect(pred?.confidence).toBe(90);
    const update = contract.state.predictionUpdates.get(0);
    expect(update?.updateProbability).toBe(85);
    expect(update?.updateConfidence).toBe(90);
  });

  it("rejects update for non-existent prediction", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.updatePrediction(99, 85, 90);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("rejects update by non-creator", () => {
    contract.setAuthorityContract("ST2TEST");
    const dataHash = new Uint8Array(32).fill(0);
    contract.registerPrediction(
      1,
      dataHash,
      75,
      80,
      "Locust",
      "Africa",
      100,
      "high"
    );
    contract.caller = "ST3FAKE";
    const result = contract.updatePrediction(0, 85, 90);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("rejects update for expired prediction", () => {
    contract.setAuthorityContract("ST2TEST");
    const dataHash = new Uint8Array(32).fill(0);
    contract.registerPrediction(
      1,
      dataHash,
      75,
      80,
      "Locust",
      "Africa",
      100,
      "high"
    );
    contract.blockHeight = 101;
    const result = contract.updatePrediction(0, 85, 90);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("verifies a prediction successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const dataHash = new Uint8Array(32).fill(0);
    contract.registerPrediction(
      1,
      dataHash,
      75,
      80,
      "Locust",
      "Africa",
      100,
      "high"
    );
    const result = contract.verifyPrediction(0, 90);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const pred = contract.getPrediction(0);
    expect(pred?.accuracyScore).toBe(90);
    expect(pred?.verified).toBe(true);
  });

  it("rejects verification without authority", () => {
    const dataHash = new Uint8Array(32).fill(0);
    contract.registerPrediction(
      1,
      dataHash,
      75,
      80,
      "Locust",
      "Africa",
      100,
      "high"
    );
    const result = contract.verifyPrediction(0, 90);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("rejects invalid accuracy score", () => {
    contract.setAuthorityContract("ST2TEST");
    const dataHash = new Uint8Array(32).fill(0);
    contract.registerPrediction(
      1,
      dataHash,
      75,
      80,
      "Locust",
      "Africa",
      100,
      "high"
    );
    const result = contract.verifyPrediction(0, 101);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("returns correct prediction count", () => {
    contract.setAuthorityContract("ST2TEST");
    const dataHash = new Uint8Array(32).fill(0);
    contract.registerPrediction(
      1,
      dataHash,
      75,
      80,
      "Locust",
      "Africa",
      100,
      "high"
    );
    contract.registerPrediction(
      2,
      dataHash,
      60,
      70,
      "Aphid",
      "Europe",
      200,
      "medium"
    );
    const result = contract.getPredictionCount();
    expect(result.ok).toBe(true);
    expect(result.value).toBe(2);
  });

  it("returns predictions by model", () => {
    contract.setAuthorityContract("ST2TEST");
    const dataHash = new Uint8Array(32).fill(0);
    contract.registerPrediction(
      1,
      dataHash,
      75,
      80,
      "Locust",
      "Africa",
      100,
      "high"
    );
    contract.registerPrediction(
      1,
      dataHash,
      60,
      70,
      "Aphid",
      "Europe",
      200,
      "medium"
    );
    const result = contract.getPredictionsByModel(1);
    expect(result).toEqual([0, 1]);
  });

  it("rejects registration with max predictions exceeded", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.state.maxPredictions = 1;
    const dataHash = new Uint8Array(32).fill(0);
    contract.registerPrediction(
      1,
      dataHash,
      75,
      80,
      "Locust",
      "Africa",
      100,
      "high"
    );
    const result = contract.registerPrediction(
      2,
      dataHash,
      60,
      70,
      "Aphid",
      "Europe",
      200,
      "medium"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_MAX_PREDICTIONS_EXCEEDED);
  });

  it("sets registration fee successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.setRegistrationFee(1000);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.registrationFee).toBe(1000);
    const dataHash = new Uint8Array(32).fill(0);
    contract.registerPrediction(
      1,
      dataHash,
      75,
      80,
      "Locust",
      "Africa",
      100,
      "high"
    );
    expect(contract.stxTransfers).toEqual([{ amount: 1000, from: "ST1TEST", to: "ST2TEST" }]);
  });

  it("rejects invalid authority contract", () => {
    const result = contract.setAuthorityContract("SP000000000000000000002Q6VF78");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });
});