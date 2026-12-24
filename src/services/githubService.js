const username = 'hikz'

export async function getUserAndRepos(){
  const profileRes = await fetch(`https://api.github.com/users/${username}`);
  if (!profileRes.ok) {
    throw new Error(`Gagal memuat profil GitHub (${profileRes.status})`);
  }
  const profile = await profileRes.json();

  const reposRes = await fetch(`https://api.github.com/users/${username}/repos`);
  if (!reposRes.ok) throw new Error(`Gagal memuat repositori GitHub (${reposRes.status})`);
  const repos = await reposRes.json();
  if (!Array.isArray(repos)) throw new Error('Data repositori GitHub tidak valid');

  // The repository response already includes the primary language, including for forks.
  return [profile, repos];
}
