<?php
// ================================================================
// tpm.php — API TPM (Total Productive Maintenance)
// ================================================================
require_once __DIR__ . '/config.php';

$db     = getDB();
$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? '';

switch ($action) {
  case 'identifikasi_list':   handleIdentifikasiList($db); break;
  case 'identifikasi_save':   handleIdentifikasiSave($db); break;
  case 'identifikasi_delete': handleIdentifikasiDelete($db); break;
  case 'identifikasi_detail': handleIdentifikasiDetail($db); break;
  case 'perawatan_list':      handlePerawatanList($db); break;
  case 'perawatan_save':      handlePerawatanSave($db); break;
  case 'perawatan_delete':    handlePerawatanDelete($db); break;
  case 'rutin_list':          handleRutinList($db); break;
  case 'rutin_save':          handleRutinSave($db); break;
  case 'rutin_delete':        handleRutinDelete($db); break;
  case 'rutin_check':         handleRutinCheck($db); break;
  case 'berkala_list':        handleBerkalaList($db); break;
  case 'berkala_save':        handleBerkalaSave($db); break;
  case 'berkala_delete':      handleBerkalaDelete($db); break;
  case 'berkala_check':       handleBerkalaCheck($db); break;
  case 'history_list':        handleHistoryList($db); break;
  case 'history_save':        handleHistorySave($db); break;
  case 'history_delete':      handleHistoryDelete($db); break;
  case 'summary':             handleSummary($db); break;
  case 'kode_mesin_list':     handleKodeMesinList($db); break;
  default: jsonResponse(false, null, 'Action tidak dikenal: ' . $action, 400);
}

function getBody(): array {
  static $cache = null;
  if ($cache !== null) return $cache;
  $raw = file_get_contents('php://input');
  $cache = ($raw ? json_decode($raw, true) : null) ?? [];
  return $cache;
}
function getDeptFilter(): ?int {
  // Baca dari header X-Dept-Id (dikirim apiFetch otomatis), GET, POST, atau JSON body
  $v = $_SERVER['HTTP_X_DEPT_ID']
    ?? $_GET['dept_id']
    ?? $_POST['dept_id']
    ?? null;
  if (!$v) {
    $v = getBody()['dept_id'] ?? null;
  }
  return ($v && (int)$v > 0) ? (int)$v : null;
}

function handleKodeMesinList(PDO $db): void {
  $dept = getDeptFilter();
  $sql  = 'SELECT DISTINCT m.id_motor AS kode, a.nama AS area FROM motor m JOIN ref_area a ON a.id=m.area_id';
  $params = [];
  if ($dept) { $sql .= ' WHERE m.dept_id=?'; $params[] = $dept; }
  $sql .= ' ORDER BY m.id_motor';
  $s = $db->prepare($sql); $s->execute($params);
  jsonResponse(true, $s->fetchAll());
}

function handleSummary(PDO $db): void {
  $dept = getDeptFilter();
  $p    = $dept ? [$dept] : [];
  $w    = $dept ? ' WHERE dept_id=?' : '';
  $r    = [];
  // Key names match JS: d.tpm_identifikasi, d.tpm_skedul_perawatan, dst.
  $tableMap = [
    'tpm_identifikasi'              => 'tpm_identifikasi',
    'tpm_skedul_perawatan'          => 'tpm_skedul_perawatan',
    'tpm_skedul_pengecekan_rutin'   => 'tpm_skedul_pengecekan_rutin',
    'tpm_skedul_pengecekan_berkala' => 'tpm_skedul_pengecekan_berkala',
    'tpm_history_card'              => 'tpm_history_card',
  ];
  foreach ($tableMap as $table => $key) {
    $s = $db->prepare("SELECT COUNT(*) FROM $table$w"); $s->execute($p);
    $r[$key] = (int)$s->fetchColumn();
  }
  $s = $db->prepare("SELECT * FROM tpm_history_card$w ORDER BY tanggal DESC, id DESC LIMIT 5"); $s->execute($p);
  $r['recent_history'] = $s->fetchAll();
  $s = $db->prepare("SELECT COUNT(*) FROM tpm_history_card" . ($dept?' WHERE dept_id=? AND ':' WHERE ') . "MONTH(tanggal)=MONTH(NOW()) AND YEAR(tanggal)=YEAR(NOW())");
  $s->execute($p); $r['history_bulan_ini'] = (int)$s->fetchColumn();
  jsonResponse(true, $r);
}

// ── 1. IDENTIFIKASI ─────────────────────────────────────────
function handleIdentifikasiList(PDO $db): void {
  $dept = getDeptFilter(); $search = trim($_GET['search']??'');
  $sql = 'SELECT * FROM tpm_identifikasi'; $params=[]; $where=[];
  if ($dept) { $where[]='dept_id=?'; $params[]=$dept; }
  if ($search) { $where[]='(sub_mesin LIKE ? OR bagian_mesin LIKE ?)'; $params[]="%$search%"; $params[]="%$search%"; }
  if ($where) $sql.=' WHERE '.implode(' AND ',$where);
  $sql.=' ORDER BY no,id';
  $stmt=$db->prepare($sql); $stmt->execute($params); $rows=$stmt->fetchAll();
  foreach ($rows as &$row) {
    $id=$row['id'];
    $s=$db->prepare('SELECT * FROM tpm_identifikasi_perawatan_berkala WHERE identifikasi_id=? ORDER BY id'); $s->execute([$id]); $row['perawatan_berkala']=$s->fetchAll();
    $s=$db->prepare('SELECT * FROM tpm_identifikasi_pengecekan_berkala WHERE identifikasi_id=? ORDER BY id'); $s->execute([$id]); $row['pengecekan_berkala']=$s->fetchAll();
    $s=$db->prepare('SELECT * FROM tpm_identifikasi_pengecekan_rutin WHERE identifikasi_id=? ORDER BY id'); $s->execute([$id]); $row['pengecekan_rutin']=$s->fetchAll();
  }
  jsonResponse(true, $rows);
}
function handleIdentifikasiDetail(PDO $db): void {
  $id=(int)($_GET['id']??0); if(!$id) jsonResponse(false,null,'id diperlukan',400);
  $s=$db->prepare('SELECT * FROM tpm_identifikasi WHERE id=? LIMIT 1'); $s->execute([$id]); $row=$s->fetch();
  if(!$row) jsonResponse(false,null,'Tidak ditemukan',404);
  $s=$db->prepare('SELECT * FROM tpm_identifikasi_perawatan_berkala WHERE identifikasi_id=? ORDER BY id'); $s->execute([$id]); $row['perawatan_berkala']=$s->fetchAll();
  $s=$db->prepare('SELECT * FROM tpm_identifikasi_pengecekan_berkala WHERE identifikasi_id=? ORDER BY id'); $s->execute([$id]); $row['pengecekan_berkala']=$s->fetchAll();
  $s=$db->prepare('SELECT * FROM tpm_identifikasi_pengecekan_rutin WHERE identifikasi_id=? ORDER BY id'); $s->execute([$id]); $row['pengecekan_rutin']=$s->fetchAll();
  jsonResponse(true,$row);
}
function handleIdentifikasiSave(PDO $db): void {
  $d=getBody(); $dept=(int)($d['dept_id']??getDeptFilter()??0); $id=(int)($d['id']??0);
  $no=(int)($d['no']??1); $sub=trim($d['sub_mesin']??''); $bag=trim($d['bagian_mesin']??'');
  if(!$sub) jsonResponse(false,null,'sub_mesin wajib',400);
  $db->beginTransaction();
  try {
    if($id) {
      $db->prepare('UPDATE tpm_identifikasi SET dept_id=?,no=?,sub_mesin=?,bagian_mesin=? WHERE id=?')->execute([$dept,$no,$sub,$bag,$id]);
      $db->prepare('DELETE FROM tpm_identifikasi_perawatan_berkala WHERE identifikasi_id=?')->execute([$id]);
      $db->prepare('DELETE FROM tpm_identifikasi_pengecekan_berkala WHERE identifikasi_id=?')->execute([$id]);
      $db->prepare('DELETE FROM tpm_identifikasi_pengecekan_rutin WHERE identifikasi_id=?')->execute([$id]);
    } else {
      $db->prepare('INSERT INTO tpm_identifikasi (dept_id,no,sub_mesin,bagian_mesin) VALUES (?,?,?,?)')->execute([$dept,$no,$sub,$bag]);
      $id=(int)$db->lastInsertId();
    }
    $stPB=$db->prepare('INSERT INTO tpm_identifikasi_perawatan_berkala (identifikasi_id,aktivitas,frekuensi) VALUES (?,?,?)');
    foreach(($d['perawatan_berkala']??[]) as $item) if(trim($item['aktivitas']??'')) $stPB->execute([$id,trim($item['aktivitas']),trim($item['frekuensi']??'')]);
    $stBk=$db->prepare('INSERT INTO tpm_identifikasi_pengecekan_berkala (identifikasi_id,aktivitas,frekuensi) VALUES (?,?,?)');
    foreach(($d['pengecekan_berkala']??[]) as $item) if(trim($item['aktivitas']??'')) $stBk->execute([$id,trim($item['aktivitas']),trim($item['frekuensi']??'')]);
    $stRt=$db->prepare('INSERT INTO tpm_identifikasi_pengecekan_rutin (identifikasi_id,aktivitas,frekuensi) VALUES (?,?,?)');
    foreach(($d['pengecekan_rutin']??[]) as $item) if(trim($item['aktivitas']??'')) $stRt->execute([$id,trim($item['aktivitas']),trim($item['frekuensi']??'')]);
    $db->commit(); jsonResponse(true,['id'=>$id],'Disimpan');
  } catch(Exception $e) { $db->rollBack(); jsonResponse(false,null,'Gagal: '.$e->getMessage(),500); }
}
function handleIdentifikasiDelete(PDO $db): void {
  $d=getBody(); $id=(int)($d['id']??$_GET['id']??0); if(!$id) jsonResponse(false,null,'id diperlukan',400);
  $db->prepare('DELETE FROM tpm_identifikasi WHERE id=?')->execute([$id]); jsonResponse(true,null,'Dihapus');
}

// ── 2. SKEDUL PERAWATAN BERKALA ─────────────────────────────
function handlePerawatanList(PDO $db): void {
  $dept=getDeptFilter(); $tahun=(int)($_GET['tahun']??date('Y')); $search=trim($_GET['search']??'');
  $sql='SELECT * FROM tpm_skedul_perawatan WHERE tahun=?'; $params=[$tahun];
  if($dept){$sql.=' AND dept_id=?';$params[]=$dept;}
  if($search){$sql.=' AND (kode_mesin LIKE ? OR bagian_mesin LIKE ?)';$params[]="%$search%";$params[]="%$search%";}
  $sql.=' ORDER BY no,id'; $s=$db->prepare($sql); $s->execute($params); jsonResponse(true,$s->fetchAll());
}
function handlePerawatanSave(PDO $db): void {
  $d=getBody(); $dept=(int)($d['dept_id']??getDeptFilter()??0); $id=(int)($d['id']??0);
  $fields=['no','kode_mesin','bagian_mesin','frekuensi','jan','feb','mar','apr','mei','jun','jul','ags','sep','okt','nov','des','keterangan','tahun'];
  $vals=[]; foreach($fields as $f) $vals[$f]=$d[$f]??null;
  $vals['no']=(int)($vals['no']??1); $vals['tahun']=(int)($vals['tahun']??date('Y')); $vals['frekuensi']=(int)($vals['frekuensi']??3);
  if(!trim($vals['kode_mesin']??'')) jsonResponse(false,null,'kode_mesin wajib',400);
  if($id){ $sets=implode(',',array_map(fn($f)=>"$f=?",$fields)); $db->prepare("UPDATE tpm_skedul_perawatan SET $sets,dept_id=? WHERE id=?")->execute([...array_values($vals),$dept,$id]); }
  else { $cols=implode(',',$fields).',dept_id'; $ph=implode(',',array_fill(0,count($fields)+1,'?')); $db->prepare("INSERT INTO tpm_skedul_perawatan ($cols) VALUES ($ph)")->execute([...array_values($vals),$dept]); $id=(int)$db->lastInsertId(); }
  jsonResponse(true,['id'=>$id],'Disimpan');
}
function handlePerawatanDelete(PDO $db): void {
  $d=getBody(); $id=(int)($d['id']??$_GET['id']??0); if(!$id) jsonResponse(false,null,'id diperlukan',400);
  $db->prepare('DELETE FROM tpm_skedul_perawatan WHERE id=?')->execute([$id]); jsonResponse(true,null,'Dihapus');
}

// ── 3. SKEDUL PENGECEKAN RUTIN ──────────────────────────────
function handleRutinList(PDO $db): void {
  $dept=getDeptFilter(); $bulan=(int)($_GET['bulan']??date('n')); $tahun=(int)($_GET['tahun']??date('Y')); $search=trim($_GET['search']??'');
  $sql='SELECT * FROM tpm_skedul_pengecekan_rutin WHERE bulan=? AND tahun=?'; $params=[$bulan,$tahun];
  if($dept){$sql.=' AND dept_id=?';$params[]=$dept;}
  if($search){$sql.=' AND (kode_mesin LIKE ? OR bagian_mesin LIKE ?)';$params[]="%$search%";$params[]="%$search%";}
  $sql.=' ORDER BY no,id'; $s=$db->prepare($sql); $s->execute($params); jsonResponse(true,$s->fetchAll());
}
function handleRutinSave(PDO $db): void {
  $d=getBody(); $dept=(int)($d['dept_id']??getDeptFilter()??0); $id=(int)($d['id']??0);
  $tglFields=[]; for($i=1;$i<=31;$i++) $tglFields[]='tgl_'.str_pad($i,2,'0',STR_PAD_LEFT);
  $baseFields=['no','kode_mesin','no_bagian','bagian_mesin','keterangan','bulan','tahun'];
  $allFields=array_merge($baseFields,$tglFields);
  $vals=[]; foreach($baseFields as $f) $vals[$f]=$d[$f]??null; foreach($tglFields as $f) $vals[$f]=isset($d[$f])?(int)$d[$f]:0;
  $vals['no']=(int)($vals['no']??1); $vals['bulan']=(int)($vals['bulan']??date('n')); $vals['tahun']=(int)($vals['tahun']??date('Y'));
  if(!trim($vals['kode_mesin']??'')) jsonResponse(false,null,'kode_mesin wajib',400);
  if($id){ $sets=implode(',',array_map(fn($f)=>"$f=?",$allFields)); $db->prepare("UPDATE tpm_skedul_pengecekan_rutin SET $sets,dept_id=? WHERE id=?")->execute([...array_values($vals),$dept,$id]); }
  else { $cols=implode(',',$allFields).',dept_id'; $ph=implode(',',array_fill(0,count($allFields)+1,'?')); $db->prepare("INSERT INTO tpm_skedul_pengecekan_rutin ($cols) VALUES ($ph)")->execute([...array_values($vals),$dept]); $id=(int)$db->lastInsertId(); }
  jsonResponse(true,['id'=>$id],'Disimpan');
}
function handleRutinDelete(PDO $db): void {
  $d=getBody(); $id=(int)($d['id']??$_GET['id']??0); if(!$id) jsonResponse(false,null,'id diperlukan',400);
  $db->prepare('DELETE FROM tpm_skedul_pengecekan_rutin WHERE id=?')->execute([$id]); jsonResponse(true,null,'Dihapus');
}
function handleRutinCheck(PDO $db): void {
  $d=getBody(); $id=(int)($d['id']??0); $tgl=(int)($d['tgl']??0); $val=(int)($d['val']??0);
  if(!$id||$tgl<1||$tgl>31) jsonResponse(false,null,'Parameter tidak valid',400);
  $col='tgl_'.str_pad($tgl,2,'0',STR_PAD_LEFT);
  $db->prepare("UPDATE tpm_skedul_pengecekan_rutin SET $col=? WHERE id=?")->execute([$val?1:0,$id]);
  jsonResponse(true,null,'Diperbarui');
}

// ── 4. SKEDUL PENGECEKAN BERKALA ────────────────────────────
function handleBerkalaList(PDO $db): void {
  $dept=getDeptFilter(); $tahun=(int)($_GET['tahun']??date('Y')); $search=trim($_GET['search']??'');
  $sql='SELECT * FROM tpm_skedul_pengecekan_berkala WHERE tahun=?'; $params=[$tahun];
  if($dept){$sql.=' AND dept_id=?';$params[]=$dept;}
  if($search){$sql.=' AND (kode_mesin LIKE ? OR bagian_mesin LIKE ?)';$params[]="%$search%";$params[]="%$search%";}
  $sql.=' ORDER BY no,id'; $s=$db->prepare($sql); $s->execute($params); $rows=$s->fetchAll();
  foreach($rows as &$r) $r['minggu_check']=$r['minggu_check']?json_decode($r['minggu_check'],true):array_fill(0,52,false);
  jsonResponse(true,$rows);
}
function handleBerkalaSave(PDO $db): void {
  $d=getBody(); $dept=(int)($d['dept_id']??getDeptFilter()??0); $id=(int)($d['id']??0);
  $minggu=$d['minggu_check']??array_fill(0,52,false);
  if(!is_array($minggu)) $minggu=array_fill(0,52,false);
  $mingguJson=json_encode(array_map(fn($v)=>(bool)$v,array_slice($minggu,0,52)));
  $no=(int)($d['no']??1); $kode=trim($d['kode_mesin']??''); $no_bag=trim($d['no_bagian']??''); $bag=trim($d['bagian_mesin']??'');
  $frek=trim($d['frekuensi']??''); $ket=trim($d['keterangan']??''); $tahun=(int)($d['tahun']??date('Y'));
  if(!$kode) jsonResponse(false,null,'kode_mesin wajib',400);
  if($id) $db->prepare('UPDATE tpm_skedul_pengecekan_berkala SET dept_id=?,no=?,kode_mesin=?,no_bagian=?,bagian_mesin=?,frekuensi=?,minggu_check=?,keterangan=?,tahun=? WHERE id=?')->execute([$dept,$no,$kode,$no_bag,$bag,$frek,$mingguJson,$ket,$tahun,$id]);
  else { $db->prepare('INSERT INTO tpm_skedul_pengecekan_berkala (dept_id,no,kode_mesin,no_bagian,bagian_mesin,frekuensi,minggu_check,keterangan,tahun) VALUES (?,?,?,?,?,?,?,?,?)')->execute([$dept,$no,$kode,$no_bag,$bag,$frek,$mingguJson,$ket,$tahun]); $id=(int)$db->lastInsertId(); }
  jsonResponse(true,['id'=>$id],'Disimpan');
}
function handleBerkalaDelete(PDO $db): void {
  $d=getBody(); $id=(int)($d['id']??$_GET['id']??0); if(!$id) jsonResponse(false,null,'id diperlukan',400);
  $db->prepare('DELETE FROM tpm_skedul_pengecekan_berkala WHERE id=?')->execute([$id]); jsonResponse(true,null,'Dihapus');
}
function handleBerkalaCheck(PDO $db): void {
  $d=getBody(); $id=(int)($d['id']??0); $minggu=(int)($d['minggu']??0); $val=(bool)($d['val']??false);
  if(!$id||$minggu<1||$minggu>52) jsonResponse(false,null,'Parameter tidak valid',400);
  $s=$db->prepare('SELECT minggu_check FROM tpm_skedul_pengecekan_berkala WHERE id=? LIMIT 1'); $s->execute([$id]); $row=$s->fetch();
  if(!$row) jsonResponse(false,null,'Tidak ditemukan',404);
  $arr=json_decode($row['minggu_check']??'[]',true)?:array_fill(0,52,false);
  while(count($arr)<52) $arr[]=false;
  $arr[$minggu-1]=$val;
  $db->prepare('UPDATE tpm_skedul_pengecekan_berkala SET minggu_check=? WHERE id=?')->execute([json_encode($arr),$id]);
  jsonResponse(true,null,'Diperbarui');
}

// ── 5. HISTORY CARD ─────────────────────────────────────────
function handleHistoryList(PDO $db): void {
  $dept=getDeptFilter(); $kode=trim($_GET['kode_mesin']??''); $tgl_dari=trim($_GET['tgl_dari']??''); $tgl_sampai=trim($_GET['tgl_sampai']??''); $search=trim($_GET['search']??'');
  $limit=min((int)($_GET['limit']??50),200); $page=max((int)($_GET['page']??1),1); $offset=($page-1)*$limit;
  $where=[];$params=[];
  if($dept){$where[]='dept_id=?';$params[]=$dept;}
  if($kode){$where[]='kode_mesin LIKE ?';$params[]="%$kode%";}
  if($tgl_dari){$where[]='tanggal>=?';$params[]=$tgl_dari;}
  if($tgl_sampai){$where[]='tanggal<=?';$params[]=$tgl_sampai;}
  if($search){$where[]='(kode_mesin LIKE ? OR aktivitas LIKE ? OR penyebab LIKE ? OR tindakan LIKE ? OR pelaksana LIKE ?)';for($i=0;$i<5;$i++)$params[]="%$search%";}
  $wStr=$where?'WHERE '.implode(' AND ',$where):'';
  $c=$db->prepare("SELECT COUNT(*) FROM tpm_history_card $wStr"); $c->execute($params); $total=(int)$c->fetchColumn();
  $s=$db->prepare("SELECT * FROM tpm_history_card $wStr ORDER BY tanggal DESC,id DESC LIMIT ? OFFSET ?"); $s->execute([...$params,$limit,$offset]);
  jsonResponse(true,['rows'=>$s->fetchAll(),'total'=>$total,'page'=>$page,'limit'=>$limit]);
}
function handleHistorySave(PDO $db): void {
  $d=getBody(); $dept=(int)($d['dept_id']??getDeptFilter()??0); $id=(int)($d['id']??0);
  $kode=trim($d['kode_mesin']??''); $tgl=trim($d['tanggal']??''); $akt=trim($d['aktivitas']??'');
  if(!$kode||!$tgl||!$akt) jsonResponse(false,null,'kode_mesin, tanggal, aktivitas wajib',400);
  $nv=fn($k)=>($d[$k]!==''&&$d[$k]!==null)?(float)$d[$k]:null;
  $f=['dept_id'=>$dept,'kode_mesin'=>$kode,'tanggal'=>$tgl,'aktivitas'=>$akt,'status_terencana_jam'=>$nv('status_terencana_jam'),'status_abnormal_jam'=>$nv('status_abnormal_jam'),'status_darurat_jam'=>$nv('status_darurat_jam'),'penyebab'=>trim($d['penyebab']??''),'tindakan'=>trim($d['tindakan']??''),'data_teknis'=>trim($d['data_teknis']??''),'hasil'=>trim($d['hasil']??''),'pelaksana'=>trim($d['pelaksana']??'')];
  if($id){$sets=implode(',',array_map(fn($k)=>"$k=?",array_keys($f)));$db->prepare("UPDATE tpm_history_card SET $sets WHERE id=?")->execute([...array_values($f),$id]);}
  else{$cols=implode(',',array_keys($f));$ph=implode(',',array_fill(0,count($f),'?'));$db->prepare("INSERT INTO tpm_history_card ($cols) VALUES ($ph)")->execute(array_values($f));$id=(int)$db->lastInsertId();}
  jsonResponse(true,['id'=>$id],'Disimpan');
}
function handleHistoryDelete(PDO $db): void {
  $d=getBody(); $id=(int)($d['id']??$_GET['id']??0); if(!$id) jsonResponse(false,null,'id diperlukan',400);
  $db->prepare('DELETE FROM tpm_history_card WHERE id=?')->execute([$id]); jsonResponse(true,null,'Dihapus');
}
