// Password verification and authenticated storage use ring's standard primitives.
use super::*;
use base64::{engine::general_purpose::STANDARD, Engine};
use ring::{
    aead, pbkdf2,
    rand::{SecureRandom, SystemRandom},
};
use std::num::NonZeroU32;
fn rounds() -> NonZeroU32 {
    NonZeroU32::new(600_000).unwrap()
}
fn random<const N: usize>() -> Result<[u8; N]> {
    let mut b = [0; N];
    SystemRandom::new()
        .fill(&mut b)
        .map_err(|_| anyhow::anyhow!("Random source unavailable"))?;
    Ok(b)
}
fn derive(pass: &str, salt: &[u8]) -> [u8; 32] {
    let mut out = [0; 32];
    pbkdf2::derive(
        pbkdf2::PBKDF2_HMAC_SHA256,
        rounds(),
        salt,
        pass.as_bytes(),
        &mut out,
    );
    out
}
pub fn password(pass: &str) -> Result<V> {
    let salt = random::<16>()?;
    Ok(json!({"salt":STANDARD.encode(salt),"hash":STANDARD.encode(derive(pass,&salt))}))
}
pub fn verify(config: &V, pass: &str) -> Result<()> {
    let salt = STANDARD.decode(field(config, "salt"))?;
    let hash = STANDARD.decode(field(config, "hash"))?;
    ensure!(
        salt.len() == 16 && hash.len() == 32 && !pass.is_empty(),
        "Password required"
    );
    pbkdf2::verify(
        pbkdf2::PBKDF2_HMAC_SHA256,
        rounds(),
        &salt,
        pass.as_bytes(),
        &hash,
    )
    .map_err(|_| anyhow::anyhow!("Wrong password"))
}
pub struct Vault(Option<aead::LessSafeKey>);
impl Vault {
    pub fn unlock(r: &mut V, pass: &str, fresh: bool) -> Result<Self> {
        let creating = fresh && !pass.is_empty();
        if creating {
            ensure!(
                pass.chars().count() >= 10,
                "History passphrase needs at least 10 characters"
            );
            r["vault"] = json!({"salt":STANDARD.encode(random::<16>()?)});
        }
        if r["vault"].is_null() {
            ensure!(
                pass.is_empty(),
                "Create a new server to enable encrypted history"
            );
            return Ok(Self(None));
        }
        let salt = STANDARD.decode(field(&r["vault"], "salt"))?;
        ensure!(
            !pass.is_empty() && salt.len() == 16,
            "History passphrase required"
        );
        let key = aead::UnboundKey::new(&aead::AES_256_GCM, &derive(pass, &salt))
            .map_err(|_| anyhow::anyhow!("Invalid key"))?;
        let vault = Self(Some(aead::LessSafeKey::new(key)));
        if creating {
            r["vault"]["check"] = json!(vault.seal("check", b"Sugar-8")?)
        } else {
            ensure!(
                vault.open("check", field(&r["vault"], "check").as_bytes())? == b"Sugar-8",
                "Invalid passphrase"
            )
        }
        Ok(vault)
    }
    // The same protection for binary data. Sealed data grows by a fixed number of bytes.
    pub fn overhead(&self) -> usize {
        if self.0.is_some() {
            28
        } else {
            0
        }
    }
    pub fn seal_raw(&self, kind: &str, data: &[u8]) -> Result<Vec<u8>> {
        let Some(key) = &self.0 else {
            return Ok(data.to_vec());
        };
        let nonce = random::<12>()?;
        let mut buf = data.to_owned();
        key.seal_in_place_append_tag(
            aead::Nonce::assume_unique_for_key(nonce),
            aead::Aad::from(kind.as_bytes()),
            &mut buf,
        )
        .map_err(|_| anyhow::anyhow!("History encryption failed"))?;
        Ok([nonce.as_slice(), &buf].concat())
    }
    pub fn open_raw(&self, kind: &str, data: &[u8]) -> Result<Vec<u8>> {
        let Some(key) = &self.0 else {
            return Ok(data.to_vec());
        };
        ensure!(data.len() >= 28, "Incomplete encrypted data");
        let mut buf = data.to_vec();
        let (nonce, body) = buf.split_at_mut(12);
        let nonce = aead::Nonce::try_assume_unique_for_key(nonce)
            .map_err(|_| anyhow::anyhow!("Invalid nonce"))?;
        Ok(key
            .open_in_place(nonce, aead::Aad::from(kind.as_bytes()), body)
            .map_err(|_| anyhow::anyhow!("Damaged data"))?
            .to_vec())
    }
    pub fn seal(&self, kind: &str, data: &[u8]) -> Result<String> {
        let Some(key) = &self.0 else {
            return Ok(std::str::from_utf8(data)?.to_owned());
        };
        let nonce = random::<12>()?;
        let mut buf = data.to_owned();
        key.seal_in_place_append_tag(
            aead::Nonce::assume_unique_for_key(nonce),
            aead::Aad::from(kind.as_bytes()),
            &mut buf,
        )
        .map_err(|_| anyhow::anyhow!("History encryption failed"))?;
        Ok(STANDARD.encode([nonce.as_slice(), &buf].concat()))
    }
    pub fn open(&self, kind: &str, data: &[u8]) -> Result<Vec<u8>> {
        let Some(key) = &self.0 else {
            return Ok(data.to_vec());
        };
        let mut buf = STANDARD.decode(data)?;
        ensure!(buf.len() >= 28, "Incomplete encrypted data");
        let (nonce, body) = buf.split_at_mut(12);
        let nonce = aead::Nonce::try_assume_unique_for_key(nonce)
            .map_err(|_| anyhow::anyhow!("Invalid nonce"))?;
        Ok(key
            .open_in_place(nonce, aead::Aad::from(kind.as_bytes()), body)
            .map_err(|_| anyhow::anyhow!("Wrong history passphrase or damaged data"))?
            .to_vec())
    }
}
