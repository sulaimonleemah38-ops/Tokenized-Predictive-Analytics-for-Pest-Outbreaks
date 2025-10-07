(define-constant ERR-NOT-AUTHORIZED u100)
(define-constant ERR-INVALID-PREDICTION-ID u101)
(define-constant ERR-INVALID-PROBABILITY u102)
(define-constant ERR-INVALID-PEST-TYPE u103)
(define-constant ERR-INVALID-REGION u104)
(define-constant ERR-INVALID-TIMESTAMP u105)
(define-constant ERR-INVALID-MODEL-ID u106)
(define-constant ERR-INVALID-DATA-HASH u107)
(define-constant ERR-PREDICTION-EXISTS u108)
(define-constant ERR-PREDICTION-NOT-FOUND u109)
(define-constant ERR-INVALID-ACCURACY-SCORE u110)
(define-constant ERR-INVALID-STATUS u111)
(define-constant ERR-INVALID-UPDATE-PARAM u112)
(define-constant ERR-UPDATE-NOT-ALLOWED u113)
(define-constant ERR-MAX-PREDICTIONS-EXCEEDED u114)
(define-constant ERR-INVALID-CONFIDENCE u115)
(define-constant ERR-INVALID-RISK-LEVEL u116)
(define-constant ERR-INVALID-EXPIRY u117)
(define-constant ERR-EXPIRED-PREDICTION u118)
(define-constant ERR-AUTHORITY-NOT-VERIFIED u119)
(define-constant ERR-INVALID-VERIFIER u120)

(define-data-var next-prediction-id uint u0)
(define-data-var max-predictions uint u10000)
(define-data-var registration-fee uint u500)
(define-data-var authority-contract (optional principal) none)

(define-map predictions
  uint
  {
    model-id: uint,
    data-hash: (buff 32),
    probability: uint,
    confidence: uint,
    pest-type: (string-utf8 50),
    region: (string-utf8 100),
    timestamp: uint,
    expiry: uint,
    creator: principal,
    status: bool,
    accuracy-score: uint,
    risk-level: (string-utf8 20),
    verified: bool
  }
)

(define-map predictions-by-model
  uint
  (list 100 uint)
)

(define-map prediction-updates
  uint
  {
    update-probability: uint,
    update-confidence: uint,
    update-timestamp: uint,
    updater: principal
  }
)

(define-read-only (get-prediction (id uint))
  (map-get? predictions id)
)

(define-read-only (get-prediction-updates (id uint))
  (map-get? prediction-updates id)
)

(define-read-only (get-predictions-by-model (model-id uint))
  (map-get? predictions-by-model model-id)
)

(define-private (validate-probability (prob uint))
  (if (and (>= prob u0) (<= prob u100))
      (ok true)
      (err ERR-INVALID-PROBABILITY))
)

(define-private (validate-confidence (conf uint))
  (if (and (>= conf u0) (<= conf u100))
      (ok true)
      (err ERR-INVALID-CONFIDENCE))
)

(define-private (validate-pest-type (ptype (string-utf8 50)))
  (if (and (> (len ptype) u0) (<= (len ptype) u50))
      (ok true)
      (err ERR-INVALID-PEST-TYPE))
)

(define-private (validate-region (reg (string-utf8 100)))
  (if (and (> (len reg) u0) (<= (len reg) u100))
      (ok true)
      (err ERR-INVALID-REGION))
)

(define-private (validate-timestamp (ts uint))
  (if (>= ts block-height)
      (ok true)
      (err ERR-INVALID-TIMESTAMP))
)

(define-private (validate-expiry (exp uint))
  (if (> exp block-height)
      (ok true)
      (err ERR-INVALID-EXPIRY))
)

(define-private (validate-model-id (mid uint))
  (if (> mid u0)
      (ok true)
      (err ERR-INVALID-MODEL-ID))
)

(define-private (validate-data-hash (dhash (buff 32)))
  (if (is-eq (len dhash) u32)
      (ok true)
      (err ERR-INVALID-DATA-HASH))
)

(define-private (validate-accuracy-score (score uint))
  (if (and (>= score u0) (<= score u100))
      (ok true)
      (err ERR-INVALID-ACCURACY-SCORE))
)

(define-private (validate-risk-level (rlevel (string-utf8 20)))
  (if (or (is-eq rlevel "low") (is-eq rlevel "medium") (is-eq rlevel "high"))
      (ok true)
      (err ERR-INVALID-RISK-LEVEL))
)

(define-private (validate-principal (p principal))
  (if (not (is-eq p 'SP000000000000000000002Q6VF78))
      (ok true)
      (err ERR-NOT-AUTHORIZED))
)

(define-public (set-authority-contract (contract-principal principal))
  (begin
    (try! (validate-principal contract-principal))
    (asserts! (is-none (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set authority-contract (some contract-principal))
    (ok true)
  )
)

(define-public (set-max-predictions (new-max uint))
  (begin
    (asserts! (> new-max u0) (err ERR-INVALID-UPDATE-PARAM))
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set max-predictions new-max)
    (ok true)
  )
)

(define-public (set-registration-fee (new-fee uint))
  (begin
    (asserts! (>= new-fee u0) (err ERR-INVALID-UPDATE-PARAM))
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set registration-fee new-fee)
    (ok true)
  )
)

(define-public (register-prediction
  (model-id uint)
  (data-hash (buff 32))
  (probability uint)
  (confidence uint)
  (pest-type (string-utf8 50))
  (region (string-utf8 100))
  (expiry uint)
  (risk-level (string-utf8 20))
)
  (let (
        (next-id (var-get next-prediction-id))
        (current-max (var-get max-predictions))
        (authority (var-get authority-contract))
      )
    (asserts! (< next-id current-max) (err ERR-MAX-PREDICTIONS-EXCEEDED))
    (try! (validate-model-id model-id))
    (try! (validate-data-hash data-hash))
    (try! (validate-probability probability))
    (try! (validate-confidence confidence))
    (try! (validate-pest-type pest-type))
    (try! (validate-region region))
    (try! (validate-expiry expiry))
    (try! (validate-risk-level risk-level))
    (asserts! (is-none (get-prediction next-id)) (err ERR-PREDICTION-EXISTS))
    (let ((authority-recipient (unwrap! authority (err ERR-AUTHORITY-NOT-VERIFIED))))
      (try! (stx-transfer? (var-get registration-fee) tx-sender authority-recipient))
    )
    (map-set predictions next-id
      {
        model-id: model-id,
        data-hash: data-hash,
        probability: probability,
        confidence: confidence,
        pest-type: pest-type,
        region: region,
        timestamp: block-height,
        expiry: expiry,
        creator: tx-sender,
        status: true,
        accuracy-score: u0,
        risk-level: risk-level,
        verified: false
      }
    )
    (let ((existing-list (default-to (list) (map-get? predictions-by-model model-id))))
      (map-set predictions-by-model model-id (append existing-list next-id))
    )
    (var-set next-prediction-id (+ next-id u1))
    (print { event: "prediction-registered", id: next-id })
    (ok next-id)
  )
)

(define-public (update-prediction
  (prediction-id uint)
  (new-probability uint)
  (new-confidence uint)
)
  (let ((pred (map-get? predictions prediction-id)))
    (match pred
      p
        (begin
          (asserts! (is-eq (get creator p) tx-sender) (err ERR-NOT-AUTHORIZED))
          (asserts! (< block-height (get expiry p)) (err ERR-EXPIRED-PREDICTION))
          (try! (validate-probability new-probability))
          (try! (validate-confidence new-confidence))
          (map-set predictions prediction-id
            (merge p {
              probability: new-probability,
              confidence: new-confidence,
              timestamp: block-height
            })
          )
          (map-set prediction-updates prediction-id
            {
              update-probability: new-probability,
              update-confidence: new-confidence,
              update-timestamp: block-height,
              updater: tx-sender
            }
          )
          (print { event: "prediction-updated", id: prediction-id })
          (ok true)
        )
      (err ERR-PREDICTION-NOT-FOUND)
    )
  )
)

(define-public (verify-prediction (prediction-id uint) (accuracy uint))
  (let ((pred (map-get? predictions prediction-id)))
    (match pred
      p
        (begin
          (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
          (try! (validate-accuracy-score accuracy))
          (map-set predictions prediction-id
            (merge p {
              accuracy-score: accuracy,
              verified: true
            })
          )
          (print { event: "prediction-verified", id: prediction-id, accuracy: accuracy })
          (ok true)
        )
      (err ERR-PREDICTION-NOT-FOUND)
    )
  )
)

(define-public (get-prediction-count)
  (ok (var-get next-prediction-id))
)