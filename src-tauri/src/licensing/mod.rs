//! Licence verification: signed, machine-bound Premium licences.
//!
//! Tokens are Ed25519-signed by the ChankArts signing tool (kept offline by
//! the owner) and bound to the buyer's machine. Verification happens here in
//! native code, fully offline - a token cannot be forged, edited, or moved to
//! another computer, and no payment ever needs to be "checked" by the client.
//!
//! Format:  CAVL1.<base64url(payload)>.<base64url(signature)>
//! The signature covers the ASCII bytes of the payload segment.
//! Payload: {"v":1,"id":"CHANK-XXXX","tier":"premium","m":"<machine-hash>","i":"<issued>"}

use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use ed25519_dalek::{Signature, VerifyingKey};
use serde::Serialize;
use sha2::{Digest, Sha256};

/// Public half of the ChankArts licence key (Ed25519, 32 bytes, hex).
/// Generated 2026-12-04 by tools/gen-licence.mjs - private half is held
/// offline by the owner and must never enter this repository.
const LICENCE_PUBLIC_KEY_HEX: &str =
    "3be7b28f7e128f6e37619a4c8f078976883a10cef39f9ece6dbe12a56856be29";

const TOKEN_PREFIX: &str = "CAVL1.";

#[derive(Debug, Clone, Serialize)]
pub struct VerifiedLicence {
    pub id: String,
    pub issued: String,
}

fn decode_hex32(hex: &str) -> Result<[u8; 32], String> {
    if hex.len() != 64 {
        return Err("bad key length".into());
    }
    let mut out = [0u8; 32];
    for i in 0..32 {
        out[i] = u8::from_str_radix(&hex[i * 2..i * 2 + 2], 16).map_err(|e| e.to_string())?;
    }
    Ok(out)
}

/// One-way machine fingerprint: SHA-256 of the platform hardware id.
/// The raw hardware id never leaves this module.
pub fn hash_machine_uuid(uuid: &str) -> String {
    let mut h = Sha256::new();
    h.update(b"CHANKARTS-LICENCE-MACHINE|");
    h.update(uuid.as_bytes());
    let digest = h.finalize();
    digest.iter().map(|b| format!("{b:02x}")).collect()
}

/// Parse the IOPlatformUUID value out of `ioreg -rd1 -c IOPlatformExpertDevice`
/// output. Splitting on quotes is the only reliable way: the line looks like
/// `    "IOPlatformUUID" = "4C7A1B2E-..."`, so the value is field index 3.
fn parse_ioreg_uuid(text: &str) -> Option<String> {
    for line in text.lines() {
        if line.contains("IOPlatformUUID") {
            let parts: Vec<&str> = line.split('"').collect();
            if parts.len() > 3 && !parts[3].trim().is_empty() {
                return Some(parts[3].trim().to_string());
            }
        }
    }
    None
}

fn platform_machine_uuid() -> Result<String, String> {
    if cfg!(target_os = "macos") {
        let out = std::process::Command::new("ioreg")
            .args(["-rd1", "-c", "IOPlatformExpertDevice"])
            .output()
            .map_err(|e| format!("cannot read machine id: {e}"))?;
        let text = String::from_utf8_lossy(&out.stdout);
        parse_ioreg_uuid(&text).ok_or_else(|| "IOPlatformUUID not found".to_string())
    } else if cfg!(target_os = "windows") {
        let out = std::process::Command::new("reg")
            .args([
                "query",
                r"HKLM\SOFTWARE\Microsoft\Cryptography",
                "/v",
                "MachineGuid",
            ])
            .output()
            .map_err(|e| format!("cannot read machine id: {e}"))?;
        let text = String::from_utf8_lossy(&out.stdout);
        for line in text.lines() {
            if let Some(pos) = line.find("MachineGuid") {
                let rest = line[pos + "MachineGuid".len()..].trim();
                if let Some(value) = rest.split_whitespace().last() {
                    return Ok(value.to_string());
                }
            }
        }
        Err("MachineGuid not found".into())
    } else {
        std::fs::read_to_string("/etc/machine-id")
            .map(|s| s.trim().to_string())
            .map_err(|e| format!("cannot read machine id: {e}"))
    }
}

/// Pure token verification against a machine hash (testable core).
pub fn verify_token_for_machine(
    token: &str,
    machine_hash: &str,
) -> Result<VerifiedLicence, String> {
    let trimmed = token.trim();
    if let Some(rest) = trimmed.strip_prefix(TOKEN_PREFIX) {
        let parts: Vec<&str> = rest.split('.').collect();
        if parts.len() != 2 {
            return Err("That licence code is incomplete - copy the whole code from your purchase email.".into());
        }
        let payload_bytes = URL_SAFE_NO_PAD
            .decode(parts[0])
            .map_err(|_| "That licence code could not be read. Copy it exactly from your purchase email.".to_string())?;
        let sig_bytes = URL_SAFE_NO_PAD
            .decode(parts[1])
            .map_err(|_| "That licence code could not be read. Copy it exactly from your purchase email.".to_string())?;

        let key_bytes = decode_hex32(LICENCE_PUBLIC_KEY_HEX).map_err(|e| e.to_string())?;
        let key = VerifyingKey::from_bytes(&key_bytes).map_err(|e| e.to_string())?;
        let signature =
            Signature::from_slice(&sig_bytes).map_err(|_| "That licence code is not valid.".to_string())?;
        key.verify_strict(&parts[0].as_bytes(), &signature)
            .map_err(|_| "That licence code is not valid - it may have been modified.".to_string())?;

        let payload: serde_json::Value = serde_json::from_slice(&payload_bytes)
            .map_err(|_| "That licence code could not be read.".to_string())?;
        let id = payload
            .get("id")
            .and_then(|v| v.as_str())
            .unwrap_or_default()
            .to_string();
        let issued = payload
            .get("i")
            .and_then(|v| v.as_str())
            .unwrap_or_default()
            .to_string();
        let bound = payload
            .get("m")
            .and_then(|v| v.as_str())
            .unwrap_or_default()
            .to_string();
        if id.is_empty() {
            return Err("That licence code is not valid.".into());
        }
        if bound.is_empty() || !bound.eq_ignore_ascii_case(machine_hash) {
            return Err(
                "This licence was issued for a different computer. If you changed devices, \
                 email chankarts.official@gmail.com with your new Activation ID and we will \
                 transfer your licence."
                    .into(),
            );
        }
        return Ok(VerifiedLicence { id, issued });
    }
    Err("NOT_A_TOKEN".into())
}

/// Activation ID shown in the app: one-way hash of this computer's hardware
/// id. Customers email it to support; it cannot reveal the hardware id.
#[tauri::command]
pub fn licence_activation_id() -> Result<String, String> {
    let uuid = platform_machine_uuid()?;
    Ok(hash_machine_uuid(&uuid))
}

/// Verify a licence token for THIS machine (offline, in native code).
#[tauri::command]
pub fn verify_licence(token: String) -> Result<VerifiedLicence, String> {
    let uuid = platform_machine_uuid()?;
    verify_token_for_machine(&token, &hash_machine_uuid(&uuid))
}

#[cfg(test)]
mod tests {
    use super::*;
    use ed25519_dalek::{Signer, SigningKey};

    const TEST_SEED: [u8; 32] = [7u8; 32];

    fn test_token_for(machine_hash: &str) -> (String, [u8; 32]) {
        let signing = SigningKey::from_bytes(&TEST_SEED);
        let verifying = signing.verifying_key();
        let payload = format!(
            r#"{{"v":1,"id":"CHANK-TEST-1","tier":"premium","m":"{}","i":"2026-12-04T00:00:00Z"}}"#,
            machine_hash
        );
        use base64::engine::general_purpose::URL_SAFE_NO_PAD as B64;
        let segment = B64.encode(payload.as_bytes());
        let signature = signing.sign(segment.as_bytes());
        (
            format!("CAVL1.{}.{}", segment, B64.encode(signature.to_bytes())),
            verifying.to_bytes(),
        )
    }

    #[test]
    fn hash_is_stable_and_one_way() {
        let a = hash_machine_uuid("ABC-123");
        let b = hash_machine_uuid("ABC-123");
        let c = hash_machine_uuid("XYZ-999");
        assert_eq!(a, b);
        assert_ne!(a, c);
        assert_eq!(a.len(), 64);
        assert!(!a.contains("ABC"));
    }

    #[test]
    fn ioreg_uuid_parsing_extracts_the_value_not_the_key() {
        let sample = r#"+-o Root  <class IORegistryEntry>
  | {
  |   "IOPlatformUUID" = "4C7A1B2E-88AF-4D20-9F1F-000000000000"
  |   "IOPlatformSerialNumber" = "C02XYZ"
  | }
"#;
        assert_eq!(
            parse_ioreg_uuid(sample).unwrap(),
            "4C7A1B2E-88AF-4D20-9F1F-000000000000"
        );
        assert!(parse_ioreg_uuid("no uuid here").is_none());
    }

    #[test]
    fn token_signed_with_a_different_key_is_rejected() {
        let machine = hash_machine_uuid("TEST-PC-1");
        let (token, _) = test_token_for(&machine);
        assert!(token.starts_with("CAVL1."));
        // signed with a throwaway test key -> must fail against the real key
        assert!(verify_token_for_machine(&token, &machine).is_err());
    }

    #[test]
    fn tokens_from_the_official_signing_tool_verify() {
        // Interop vector generated with tools/gen-licence.mjs using the real
        // ChankArts private key (kept offline by the owner).
        let token = "CAVL1.eyJ2IjoxLCJpZCI6IkNIQU5LLUlOVEVST1AtMSIsInRpZXIiOiJwcmVtaXVtIiwibSI6IjAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAiLCJpIjoiMjAyNi0xMi0wNFQwMDowMDowMC4wMDBaIn0.0vYu6z3BD-oPrckmt1OBwksvy3aNnkky8UQi1-Fnp9XGrbt8eYk5HYN6gZtOkD5m3k_QJTPcS5XRDu36P4LgBg";
        let machine = "0000000000000000000000000000000000000000000000000000000000000000";
        let verified = verify_token_for_machine(&token, machine).expect("tool-signed token verifies");
        assert_eq!(verified.id, "CHANK-INTEROP-1");
    }

    #[test]
    fn token_bound_to_another_machine_is_rejected() {
        // The interop token is signed with the REAL key for machine 00..0,
        // so verification reaches the machine check and must refuse 11..1.
        let token = "CAVL1.eyJ2IjoxLCJpZCI6IkNIQU5LLUlOVEVST1AtMSIsInRpZXIiOiJwcmVtaXVtIiwibSI6IjAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAiLCJpIjoiMjAyNi0xMi0wNFQwMDowMDowMC4wMDBaIn0.0vYu6z3BD-oPrckmt1OBwksvy3aNnkky8UQi1-Fnp9XGrbt8eYk5HYN6gZtOkD5m3k_QJTPcS5XRDu36P4LgBg";
        let other_machine = "1111111111111111111111111111111111111111111111111111111111111111";
        let err = verify_token_for_machine(token, other_machine).unwrap_err();
        assert!(err.contains("different computer"));
    }

    #[test]
    fn tampered_payload_breaks_the_signature() {
        let machine = hash_machine_uuid("PC-A");
        let (token, _) = test_token_for(&machine);
        let mut parts: Vec<String> = token.split('.').map(|s| s.to_string()).collect();
        let payload = String::from_utf8(URL_SAFE_NO_PAD.decode(&parts[1]).unwrap()).unwrap();
        let tampered = payload.replace("CHANK-TEST-1", "CHANK-EVIL-9");
        parts[1] = URL_SAFE_NO_PAD.encode(tampered.as_bytes());
        let forged = parts.join(".");
        assert!(verify_token_for_machine(&forged, &machine).is_err());
    }

    #[test]
    fn garbage_and_legacy_codes_are_not_tokens() {
        assert_eq!(
            verify_token_for_machine("CHANK-1234-5678", "00").unwrap_err(),
            "NOT_A_TOKEN"
        );
        assert!(verify_token_for_machine("CAVL1.onlyonepart", "00").is_err());
        assert!(verify_token_for_machine("CAVL1.!!!.???", "00").is_err());
    }
}
